#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { sendNotification } from "./adapters/notify.mjs";
import { syncIssueTracker } from "./adapters/issue-tracker.mjs";
import { validateBranchName } from "./adapters/git-platform.mjs";

const VALID_EVENTS = new Set([
  "after_create",
  "after_start",
  "after_finish",
  "after_archive",
]);

function readJsonSafe(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return null;
  }
  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw.replace(/^\uFEFF/, ""));
}

function loadTaskContext(taskPath) {
  if (!taskPath) {
    return {};
  }
  const task = readJsonSafe(taskPath) || {};
  const prdPath = path.join(path.dirname(taskPath), "prd.md");
  if (fs.existsSync(prdPath)) {
    try {
      task.prdText = fs.readFileSync(prdPath, "utf8");
    } catch {
      // Ignore unreadable PRD; continue with task.json fields.
    }
  }
  return task;
}

/**
 * Execute enterprise integrations for a Trellis task lifecycle hook.
 * Always fail-soft: catches adapter errors, reports warnings, and never throws to block Trellis.
 */
export async function handleTaskEvent(options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const event = options.event ?? "";
  const stderr = options.stderr ?? process.stderr;
  const env = options.env ?? process.env;
  const configPath = options.configPath ?? path.join(cwd, ".trellis", "gw-config.json");
  const taskPath = options.taskPath ?? env.TASK_JSON_PATH ?? "";

  if (!VALID_EVENTS.has(event)) {
    stderr.write(`[gw-hook] warning: unknown lifecycle event "${event}", skipped.\n`);
    return { ok: false, reason: "unknown_event", results: {} };
  }

  let config = null;
  try {
    config = readJsonSafe(configPath);
  } catch (err) {
    stderr.write(`[gw-hook] warning: failed to parse ${configPath}: ${err.message}\n`);
    return { ok: false, reason: "invalid_config", results: {} };
  }

  if (!config) {
    return { ok: true, skipped: true, reason: "missing_config", results: {} };
  }

  let task = {};
  try {
    task = loadTaskContext(taskPath);
  } catch (err) {
    stderr.write(`[gw-hook] warning: failed to read TASK_JSON_PATH (${taskPath}): ${err.message}\n`);
  }

  const results = {};
  const runtime = {
    env,
    dryRun: options.dryRun,
    fetchImpl: options.fetchImpl,
  };

  // Optional branch naming check when starting a task
  const gitCfg = config.integrations?.gitPlatform;
  if (event === "after_start" && gitCfg?.enforceBranchOnStart && task.branch) {
    const check = validateBranchName(task.branch, gitCfg.branchPattern);
    results.branchCheck = check;
    if (!check.valid) {
      stderr.write(`[gw-hook] warning: ${check.reason}\n`);
    }
  }

  // Notification adapter
  try {
    results.notify = await sendNotification(
      config.integrations?.notify,
      event,
      task,
      runtime,
    );
  } catch (err) {
    results.notify = { ok: false, error: err.message };
    stderr.write(`[gw-hook] warning: notify adapter failed: ${err.message}\n`);
  }

  // Issue tracker adapter
  try {
    results.issueTracker = await syncIssueTracker(
      config.integrations?.issueTracker,
      event,
      task,
      runtime,
    );
  } catch (err) {
    results.issueTracker = { ok: false, error: err.message };
    stderr.write(`[gw-hook] warning: issueTracker adapter failed: ${err.message}\n`);
  }

  return { ok: true, event, results };
}

function parseArgs(argv) {
  const parsed = { event: "", taskPath: undefined, configPath: undefined, dryRun: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--task" && argv[i + 1]) {
      parsed.taskPath = argv[++i];
    } else if (arg === "--config" && argv[i + 1]) {
      parsed.configPath = argv[++i];
    } else if (arg === "--dry-run") {
      parsed.dryRun = true;
    } else if (!arg.startsWith("-") && !parsed.event) {
      parsed.event = arg;
    }
  }
  return parsed;
}

const isMain = process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  handleTaskEvent(args)
    .then((res) => {
      if (args.dryRun) {
        process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
      }
      process.exitCode = 0;
    })
    .catch((err) => {
      process.stderr.write(`[gw-hook] warning: unexpected hook error: ${err.message}\n`);
      process.exitCode = 0;
    });
}
