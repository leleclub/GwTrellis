import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildMrPayload,
  createMergeRequest,
  validateBranchName,
} from "../../../packs/hooks/adapters/git-platform.mjs";
import {
  buildIssueSyncRequest,
  extractIssueIds,
} from "../../../packs/hooks/adapters/issue-tracker.mjs";
import {
  buildNotificationPayload,
  computeWebhookSignature,
} from "../../../packs/hooks/adapters/notify.mjs";
import { handleTaskEvent } from "../../../packs/hooks/on-task-event.mjs";

const REPO_ROOT = path.resolve(
  fileURLToPath(new URL("../../..", import.meta.url)),
);
const HOOK_SCRIPT = path.join(REPO_ROOT, "packs", "hooks", "on-task-event.mjs");

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gw-hooks-test-"));
  tempDirs.push(dir);
  return dir;
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("GwTrellis enterprise hook adapters", () => {
  it("extractIssueIds extracts ZenTao, Jira, and GitHub style IDs without duplicates", () => {
    const ids = extractIssueIds({
      issueId: "ZT-1024",
      title: "支持订单导出 (PROJ-88 / ZT-1024)",
      branch: "feat/ZT-1024-order-export",
      prdText: "关联需求: #42 以及 PROJ-88",
    });

    assert.deepEqual(ids, ["ZT-1024", "PROJ-88", "#42"]);
  });

  it("validateBranchName enforces naming convention and protects main/master", () => {
    assert.equal(validateBranchName("feat/ZT-1024-order-export").valid, true);
    assert.equal(validateBranchName("fix/bug-12").valid, true);
    assert.equal(validateBranchName("hotfix/inc_99").valid, true);

    assert.equal(validateBranchName("main").valid, false);
    assert.equal(validateBranchName("master").valid, false);
    assert.equal(validateBranchName("my_random_branch").valid, false);
    assert.equal(validateBranchName("FEAT/bad").valid, false);
  });

  it("buildNotificationPayload formats payloads for feishu, wecom, and dingtalk", () => {
    const task = {
      title: "订单异步导出",
      status: "in_progress",
      branch: "feat/ZT-1024-order-export",
      issueIds: ["ZT-1024"],
      developer: "alice",
    };

    const feishu = buildNotificationPayload("feishu", "after_finish", task, {
      secret: "test-secret",
      timestampMs: 1700000000000,
    });
    assert.equal(feishu.msg_type, "interactive");
    assert.ok(feishu.card.header.title.content.includes("订单异步导出"));
    assert.ok(typeof feishu.sign === "string" && feishu.sign.length > 0);

    const wecom = buildNotificationPayload("wecom", "after_create", task);
    assert.equal(wecom.msgtype, "markdown");
    assert.ok(wecom.markdown.content.includes("ZT-1024"));

    const dingtalk = buildNotificationPayload("dingtalk", "after_archive", task);
    assert.equal(dingtalk.msgtype, "markdown");
    assert.ok(dingtalk.markdown.text.includes("任务已归档"));

    const dingSig = computeWebhookSignature("dingtalk", "sec", 1700000000000);
    assert.equal(dingSig.timestamp, "1700000000000");
    assert.ok(dingSig.sign.length > 0);
  });

  it("buildIssueSyncRequest and buildMrPayload build accurate provider requests", async () => {
    const zentaoReq = buildIssueSyncRequest(
      { provider: "zentao", baseUrl: "https://zentao.example.com/", tokenEnv: "T" },
      "after_finish",
      { title: "导出功能", branch: "feat/ZT-1024-export" },
      ["ZT-1024"],
      { T: "secret" },
    );
    assert.equal(zentaoReq.method, "PUT");
    assert.equal(zentaoReq.url, "https://zentao.example.com/api.php/v1/stories/1024");
    assert.equal(zentaoReq.body.status, "resolved");

    const gitlabMr = buildMrPayload(
      {
        provider: "gitlab",
        baseUrl: "https://gitlab.example.com/",
        projectId: "group/app",
        targetBranch: "main",
      },
      { title: "订单导出", issueId: "ZT-1024" },
      "feat/ZT-1024-order-export",
      "支持异步导出 CSV",
    );
    assert.equal(
      gitlabMr.url,
      "https://gitlab.example.com/api/v4/projects/group%2Fapp/merge_requests",
    );
    assert.equal(gitlabMr.body.source_branch, "feat/ZT-1024-order-export");
    assert.equal(gitlabMr.body.title, "[ZT-1024] 订单导出");

    const giteaDry = await createMergeRequest(
      {
        enabled: true,
        provider: "gitea",
        baseUrl: "https://gitea.example.com",
        projectId: "org/repo",
        targetBranch: "develop",
        tokenEnv: "GW_GIT_TOKEN",
        dryRun: true,
      },
      {
        branch: "fix/bug-12",
        task: { title: "修复空指针" },
        env: { GW_GIT_TOKEN: "top-secret-value" },
      },
    );
    assert.equal(giteaDry.ok, true);
    assert.equal(giteaDry.dryRun, true);
    assert.equal(giteaDry.request.url, "https://gitea.example.com/api/v1/repos/org/repo/pulls");
    assert.equal(giteaDry.request.headers.Authorization, "<REDACTED>");
  });

  it("handleTaskEvent runs in dryRun mode and stays fail-soft when TASK_JSON_PATH is missing/broken", async () => {
    const dir = makeTempDir();
    const configPath = path.join(dir, ".trellis", "gw-config.json");
    const taskDir = path.join(dir, ".trellis", "tasks", "12-16-demo");
    fs.mkdirSync(path.dirname(configPath), { recursive: true });
    fs.mkdirSync(taskDir, { recursive: true });

    fs.writeFileSync(
      configPath,
      JSON.stringify({
        integrations: {
          notify: {
            enabled: true,
            provider: "feishu",
            events: ["after_finish"],
            dryRun: true,
          },
          issueTracker: {
            enabled: true,
            provider: "jira",
            baseUrl: "https://jira.example.com",
            events: ["after_finish"],
            dryRun: true,
          },
          gitPlatform: {
            enforceBranchOnStart: true,
            branchPattern: "^feat/[a-z0-9-]+$",
          },
        },
      }),
      "utf8",
    );

    const taskPath = path.join(taskDir, "task.json");
    fs.writeFileSync(
      taskPath,
      JSON.stringify({
        name: "12-16-demo",
        title: "重构登录鉴权",
        status: "in_progress",
        branch: "feat/zt-99-auth",
      }),
      "utf8",
    );
    fs.writeFileSync(path.join(taskDir, "prd.md"), "关联单号: PROJ-99\n", "utf8");

    const stderrChunks = [];
    const stderr = { write: (s) => stderrChunks.push(s) };

    const res = await handleTaskEvent({
      cwd: dir,
      event: "after_finish",
      taskPath,
      configPath,
      stderr,
    });

    assert.equal(res.ok, true);
    assert.equal(res.results.notify.dryRun, true);
    assert.equal(res.results.notify.payload.msg_type, "interactive");
    assert.equal(res.results.issueTracker.dryRun, true);
    assert.deepEqual(res.results.issueTracker.issueIds, ["PROJ-99"]);

    // Missing or broken task.json should warn without throwing or failing CLI exit code
    const brokenTaskPath = path.join(taskDir, "broken.json");
    fs.writeFileSync(brokenTaskPath, "{invalid-json", "utf8");
    const brokenRes = await handleTaskEvent({
      cwd: dir,
      event: "after_start",
      taskPath: brokenTaskPath,
      configPath,
      stderr,
    });
    assert.equal(brokenRes.ok, true);
    assert.ok(stderrChunks.join("").includes("warning:"));

    // Spawn CLI hook directly with missing TASK_JSON_PATH -> must exit 0 and print dry-run JSON
    const proc = spawnSync(
      process.execPath,
      [HOOK_SCRIPT, "after_create", "--dry-run", "--config", configPath],
      { cwd: dir, encoding: "utf8", env: { ...process.env, TASK_JSON_PATH: "" } },
    );
    assert.equal(proc.status, 0);
    const parsedStdout = JSON.parse(proc.stdout);
    assert.equal(parsedStdout.ok, true);
    assert.equal(parsedStdout.event, "after_create");

    // UTF-8 BOM (common in Windows PowerShell 5.1) must parse cleanly
    const bomConfigPath = path.join(dir, ".trellis", "gw-config-bom.json");
    const bomTaskPath = path.join(taskDir, "task-bom.json");
    fs.writeFileSync(
      bomConfigPath,
      `\uFEFF${JSON.stringify({ integrations: { notify: { enabled: true, provider: "feishu", events: ["after_finish"], dryRun: true } } })}`,
      "utf8",
    );
    fs.writeFileSync(
      bomTaskPath,
      `\uFEFF${JSON.stringify({ name: "bom-task", title: "BOM 兼容测试", status: "in_progress" })}`,
      "utf8",
    );
    const bomProc = spawnSync(
      process.execPath,
      [HOOK_SCRIPT, "after_finish", "--dry-run", "--config", bomConfigPath, "--task", bomTaskPath],
      { cwd: dir, encoding: "utf8" },
    );
    assert.equal(bomProc.status, 0);
    assert.equal(bomProc.stderr, "");
    const bomResult = JSON.parse(bomProc.stdout);
    assert.equal(bomResult.ok, true);
    assert.equal(bomResult.results.notify.payload.msg_type, "interactive");
  });
});
