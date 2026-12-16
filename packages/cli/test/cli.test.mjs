import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { runCli } from "../src/index.mjs";
import { doctorCommand } from "../src/commands/doctor.mjs";
import { syncCommand } from "../src/commands/sync.mjs";
import { resolvePlatformId } from "../src/platforms.mjs";
import { createLogger } from "../src/utils/logger.mjs";
import { hasAllGwHooks, mergeConfigYamlHooks } from "../src/yaml-hooks.mjs";

const REPO_ROOT = path.resolve(
  fileURLToPath(new URL("../../..", import.meta.url)),
);
const CLI_BIN = path.join(REPO_ROOT, "packages", "cli", "bin", "gw-trellis.mjs");

const tempDirs = [];

function makeTempDir(prefix = "gw-trellis-test-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createSilentLogger() {
  const lines = [];
  const capture = { write: (chunk) => lines.push(String(chunk)) };
  return {
    lines,
    logger: createLogger({ quiet: false, stdout: capture, stderr: capture }),
  };
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("gw-trellis CLI", () => {
  it("packs list outputs all built-in specs, skills, agents, and hooks", async () => {
    const { lines, logger } = createSilentLogger();
    const code = await runCli(["packs", "list"], { logger });
    assert.equal(code, 0);

    const output = lines.join("");
    for (const id of [
      "common",
      "java-spring",
      "vue-ts",
      "zh-standard",
      "gw-prd-zh",
      "gw-code-review",
      "gw-unit-test",
      "gw-security-audit",
      "gw-reviewer",
      "gw-tester",
      "gw-security",
      "enterprise-hooks",
    ]) {
      assert.match(output, new RegExp(`\\b${id}\\b`));
    }
  });

  it("init writes all expected specs, templates, multi-platform skills/agents, hooks, and manifest", async () => {
    const targetDir = makeTempDir();
    const { logger } = createSilentLogger();

    const code = await runCli(
      [
        "init",
        "--target",
        targetDir,
        "--skip-upstream",
        "--stack",
        "java-spring,vue-ts",
        "--platforms",
        "claude-code,cursor,codex",
      ],
      { logger },
    );
    assert.equal(code, 0);

    const expectedFiles = [
      ".trellis/gw-config.json",
      ".trellis/.gw-manifest.json",
      ".trellis/config.yaml",
      ".trellis/workflow.md",
      ".trellis/spec/guides/gw-index.md",
      ".trellis/spec/guides/gw-workflow.md",
      ".trellis/spec/guides/gw-git-convention.md",
      ".trellis/spec/guides/gw-security-baseline.md",
      ".trellis/spec/backend/index.md",
      ".trellis/spec/backend/coding-standards.md",
      ".trellis/spec/backend/api-design.md",
      ".trellis/spec/backend/persistence-and-tx.md",
      ".trellis/spec/backend/testing-and-security.md",
      ".trellis/spec/frontend/index.md",
      ".trellis/spec/frontend/coding-standards.md",
      ".trellis/spec/frontend/vue3-composition.md",
      ".trellis/spec/frontend/state-and-api.md",
      ".trellis/spec/frontend/ui-and-performance.md",
      ".trellis/templates/gw/prd-template.zh.md",
      ".trellis/templates/gw/design-template.zh.md",
      ".trellis/templates/gw/review-checklist.zh.md",
      ".agents/skills/gw-prd-zh/SKILL.md",
      ".agents/skills/gw-code-review/SKILL.md",
      ".agents/skills/gw-unit-test/SKILL.md",
      ".agents/skills/gw-security-audit/SKILL.md",
      ".claude/skills/gw-prd-zh/SKILL.md",
      ".cursor/skills/gw-code-review/SKILL.md",
      ".trellis/agents/gw-reviewer.md",
      ".trellis/agents/gw-tester.md",
      ".trellis/agents/gw-security.md",
      ".claude/agents/gw-reviewer.md",
      ".cursor/agents/gw-tester.md",
      ".codex/agents/gw-reviewer.toml",
      ".codex/agents/gw-tester.toml",
      ".codex/agents/gw-security.toml",
      ".trellis/scripts/gw/on-task-event.mjs",
      ".trellis/scripts/gw/adapters/notify.mjs",
      ".trellis/scripts/gw/adapters/issue-tracker.mjs",
      ".trellis/scripts/gw/adapters/git-platform.mjs",
    ];

    for (const rel of expectedFiles) {
      const fullPath = path.join(targetDir, rel);
      assert.ok(fs.existsSync(fullPath), `Expected file to exist: ${rel}`);
    }

    // Verify Codex TOML structure
    const codexToml = fs.readFileSync(
      path.join(targetDir, ".codex/agents/gw-reviewer.toml"),
      "utf8",
    );
    assert.match(codexToml, /^name = "gw-reviewer"/m);
    assert.match(codexToml, /^description = "/m);
    assert.match(codexToml, /developer_instructions = """/);

    // Verify config.yaml hooks & workflow.md markers
    const configYaml = fs.readFileSync(
      path.join(targetDir, ".trellis/config.yaml"),
      "utf8",
    );
    assert.equal(hasAllGwHooks(configYaml), true);

    const workflowMd = fs.readFileSync(
      path.join(targetDir, ".trellis/workflow.md"),
      "utf8",
    );
    assert.ok(workflowMd.includes("<!-- GW-TRELLIS:BEGIN -->"));
    assert.ok(workflowMd.includes("<!-- GW-TRELLIS:END -->"));

    // Verify manifest keys always use POSIX forward slashes
    const manifest = JSON.parse(
      fs.readFileSync(path.join(targetDir, ".trellis/.gw-manifest.json"), "utf8"),
    );
    for (const key of Object.keys(manifest.files)) {
      assert.equal(key.includes("\\"), false, `Unexpected backslash in manifest key: ${key}`);
    }
  });

  it("sync is idempotent and protects local edits unless --force is passed", async () => {
    const targetDir = makeTempDir();
    const { logger } = createSilentLogger();

    await runCli(
      [
        "init",
        "--target",
        targetDir,
        "--skip-upstream",
        "--stack",
        "java-spring,vue-ts",
        "--platforms",
        "claude-code",
      ],
      { logger },
    );

    const firstSync = await syncCommand(["--target", targetDir], { logger });
    assert.equal(firstSync.summary.created.length, 0);
    assert.equal(firstSync.summary.updated.length, 0);
    assert.equal(firstSync.summary.skippedConflicts.length, 0);
    assert.equal(firstSync.configYamlChanged, false);
    assert.equal(firstSync.workflowChanged, false);

    // Simulate local developer customization on a managed spec file
    const specPath = path.join(targetDir, ".trellis/spec/backend/coding-standards.md");
    const customText = "# Local team edit\n";
    fs.writeFileSync(specPath, customText, "utf8");

    const conflictSync = await syncCommand(["--target", targetDir], { logger });
    assert.deepEqual(conflictSync.summary.skippedConflicts, [
      ".trellis/spec/backend/coding-standards.md",
    ]);
    assert.equal(fs.readFileSync(specPath, "utf8"), customText);

    const forcedSync = await syncCommand(["--target", targetDir, "--force"], { logger });
    assert.ok(
      forcedSync.summary.updated.includes(".trellis/spec/backend/coding-standards.md"),
    );
    assert.notEqual(fs.readFileSync(specPath, "utf8"), customText);
  });

  it("doctor verifies initialized repo and detects drifted or missing files", async () => {
    const targetDir = makeTempDir();
    const { logger } = createSilentLogger();

    await runCli(
      ["init", "--target", targetDir, "--skip-upstream", "--stack", "java-spring"],
      { logger },
    );

    const healthy = await doctorCommand(["--target", targetDir, "--strict"], { logger });
    assert.equal(healthy.code, 0);
    assert.equal(healthy.report.ok, true);
    assert.equal(healthy.report.project.driftedFiles.length, 0);
    assert.equal(healthy.report.project.missingFiles.length, 0);

    // Simulate drift + deletion
    const driftedTarget = path.join(targetDir, ".trellis/spec/guides/gw-index.md");
    const missingTarget = path.join(targetDir, ".trellis/spec/backend/api-design.md");
    fs.appendFileSync(driftedTarget, "\n<!-- local drift -->\n");
    fs.unlinkSync(missingTarget);

    const unhealthy = await doctorCommand(["--target", targetDir, "--strict"], { logger });
    assert.equal(unhealthy.code, 1);
    assert.ok(
      unhealthy.report.project.driftedFiles.includes(".trellis/spec/guides/gw-index.md"),
    );
    assert.ok(
      unhealthy.report.project.missingFiles.includes(".trellis/spec/backend/api-design.md"),
    );
  });

  it("yaml-hooks merges cleanly into empty, commented, and active custom hooks configs", () => {
    // (a) empty config
    const fromEmpty = mergeConfigYamlHooks("");
    assert.equal(hasAllGwHooks(fromEmpty), true);
    assert.equal(mergeConfigYamlHooks(fromEmpty), fromEmpty);

    // (b) upstream commented hooks section
    const commentedConfig = [
      'session_commit_message: "chore: record journal"',
      "# hooks:",
      "#   after_create:",
      "#     - \"echo 'Task created'\"",
      "default_package: cli",
      "",
    ].join("\n");
    const fromCommented = mergeConfigYamlHooks(commentedConfig);
    assert.equal(hasAllGwHooks(fromCommented), true);
    assert.ok(fromCommented.includes("default_package: cli"));
    assert.equal(mergeConfigYamlHooks(fromCommented), fromCommented);

    // (c) pre-existing active hooks block with custom user hooks
    const activeHooksConfig = [
      "hooks:",
      "  after_create:",
      '    - "echo custom-create"',
      "  after_finish: []",
      "",
      "default_package: backend",
      "",
    ].join("\n");
    const mergedActive = mergeConfigYamlHooks(activeHooksConfig);
    assert.equal(hasAllGwHooks(mergedActive), true);
    assert.ok(mergedActive.includes('"echo custom-create"'));
    assert.ok(mergedActive.includes("default_package: backend"));
    assert.equal(mergedActive.includes("after_finish: []"), false);
    // Re-running must remain idempotent
    assert.equal(mergeConfigYamlHooks(mergedActive), mergedActive);
  });

  it("resolves qoder-cn and qodercn aliases to qoder and deduplicates", async () => {
    assert.equal(resolvePlatformId("qoder"), "qoder");
    assert.equal(resolvePlatformId("qoder-cn"), "qoder");
    assert.equal(resolvePlatformId("qodercn"), "qoder");

    const targetDir = makeTempDir();
    const { logger } = createSilentLogger();
    const code = await runCli(
      [
        "init",
        "--target",
        targetDir,
        "--skip-upstream",
        "--stack=",
        "--platforms",
        "qoder,qoder-cn",
      ],
      { logger },
    );
    assert.equal(code, 0);
    assert.ok(fs.existsSync(path.join(targetDir, ".qoder/skills/gw-prd-zh/SKILL.md")));
    assert.ok(fs.existsSync(path.join(targetDir, ".qoder/agents/gw-reviewer.md")));

    const gwCfg = JSON.parse(
      fs.readFileSync(path.join(targetDir, ".trellis/gw-config.json"), "utf8"),
    );
    assert.deepEqual(gwCfg.platforms, ["qoder"]);
  });

  it("bin entrypoint handles --help and mr --dry-run safely", () => {
    const helpRes = spawnSync(process.execPath, [CLI_BIN, "--help"], {
      encoding: "utf8",
    });
    assert.equal(helpRes.status, 0);
    assert.ok(helpRes.stdout.includes("GwTrellis"));

    const targetDir = makeTempDir();
    const mrRes = spawnSync(
      process.execPath,
      [CLI_BIN, "mr", "--target", targetDir, "--branch", "feat/ZT-100-demo", "--dry-run"],
      { encoding: "utf8" },
    );
    assert.equal(mrRes.status, 0);
    assert.ok(mrRes.stdout.includes("merge_requests"));
  });
});
