import path from "node:path";
import { GW_CONFIG_REL_PATH, GW_VERSION } from "../constants.mjs";
import { applyManagedFiles } from "../manifest.mjs";
import {
  collectOverlayFiles,
  getAvailableStackIds,
  validateStacks,
} from "../packs.mjs";
import { detectConfiguredPlatforms } from "../platforms.mjs";
import { runUpstreamCommand } from "../upstream.mjs";
import { parseCliArgs, splitCsvOption } from "../utils/args.mjs";
import {
  readFileIfExists,
  readJsonIfExists,
  writeFileEnsuringDir,
} from "../utils/fs.mjs";
import { createLogger } from "../utils/logger.mjs";
import { injectWorkflowAddendum } from "../workflow-inject.mjs";
import { mergeConfigYamlHooks } from "../yaml-hooks.mjs";

const SYNC_HELP = `用法: gw-trellis sync|update [选项]

选项:
  -t, --target <dir>       目标仓库路径（默认当前目录）
  -s, --stack <list>       覆盖技术栈规范包，逗号分隔（如 java-spring,vue-ts）
  -p, --platforms <list>   显式指定分发平台，逗号分隔
      --skip-upstream      update 时跳过调用官方 trellis update
  -f, --force              强制覆盖本地已修改的托管文件
      --dry-run            预览将要变更的文件，不落盘
  -h, --help               显示帮助信息
`;

/**
 * Shared overlay synchronization pipeline used by both `init` and `sync/update`.
 */
export function applyOverlayToTarget({
  targetDir,
  stacks,
  platforms,
  force = false,
  dryRun = false,
  logger = createLogger(),
}) {
  const validStacks = validateStacks(stacks);
  const detectedPlatforms = detectConfiguredPlatforms(targetDir, platforms);
  const desiredFiles = collectOverlayFiles({
    stacks: validStacks,
    platforms: detectedPlatforms,
  });

  const manifestSummary = applyManagedFiles(targetDir, desiredFiles, {
    force,
    dryRun,
    version: GW_VERSION,
  });

  // Merge GwTrellis task lifecycle hooks into `.trellis/config.yaml`
  const configYamlPath = path.join(targetDir, ".trellis", "config.yaml");
  const existingConfigYaml = readFileIfExists(configYamlPath) ?? "";
  const mergedConfigYaml = mergeConfigYamlHooks(existingConfigYaml);
  const configYamlChanged = mergedConfigYaml !== existingConfigYaml;
  if (configYamlChanged && !dryRun) {
    writeFileEnsuringDir(configYamlPath, mergedConfigYaml);
  }

  // Inject GwTrellis addendum into `.trellis/workflow.md`
  const workflowPath = path.join(targetDir, ".trellis", "workflow.md");
  const existingWorkflow = readFileIfExists(workflowPath) ?? "# Development Workflow\n";
  const mergedWorkflow = injectWorkflowAddendum(existingWorkflow);
  const workflowChanged = mergedWorkflow !== existingWorkflow;
  if (workflowChanged && !dryRun) {
    writeFileEnsuringDir(workflowPath, mergedWorkflow);
  }

  logger.info(
    `技术栈: ${validStacks.length > 0 ? validStacks.join(", ") : "(仅通用规范)"}`,
  );
  logger.info(
    `适配平台: ${detectedPlatforms.length > 0 ? detectedPlatforms.join(", ") : "(通用 .agents/skills 与 .trellis/agents)"}`,
  );
  logger.success(
    `文件同步${dryRun ? " [dry-run]" : ""}: 新增 ${manifestSummary.created.length}，更新 ${manifestSummary.updated.length}，未变化 ${manifestSummary.unchanged.length}，冲突跳过 ${manifestSummary.skippedConflicts.length}`,
  );

  if (manifestSummary.skippedConflicts.length > 0) {
    logger.warn("以下托管文件存在本地修改已跳过覆盖（如需覆盖请追加 --force）:");
    for (const rel of manifestSummary.skippedConflicts) {
      logger.warn(`  - ${rel}`);
    }
  }

  return {
    stacks: validStacks,
    platforms: detectedPlatforms,
    summary: manifestSummary,
    configYamlChanged,
    workflowChanged,
  };
}

/**
 * Handle `gw-trellis sync` and `gw-trellis update`.
 */
export async function syncCommand(argv, { logger = createLogger(), withUpstream = false } = {}) {
  const { flags } = parseCliArgs(argv, {
    valueFlags: ["target", "stack", "platforms"],
    booleanFlags: ["skip-upstream", "force", "dry-run", "help"],
    aliases: { t: "target", s: "stack", p: "platforms", f: "force", h: "help" },
  });

  if (flags.help) {
    logger.info(SYNC_HELP);
    return { code: 0 };
  }

  const targetDir = path.resolve(flags.target || process.cwd());
  const dryRun = Boolean(flags["dry-run"]);
  const force = Boolean(flags.force);

  if (withUpstream && !flags["skip-upstream"]) {
    logger.step("调用官方 trellis update 更新上游基础模板...");
    const up = runUpstreamCommand("update", [], { cwd: targetDir, dryRun });
    if (!up.ok) {
      throw new Error(`${up.message}\n提示：若仅更新团队叠加层，可追加 --skip-upstream。`);
    }
    logger.info(up.message);
  }

  const gwConfigPath = path.join(targetDir, GW_CONFIG_REL_PATH);
  const existingGwConfig = readJsonIfExists(gwConfigPath);

  const stacks = flags.stack !== undefined
    ? splitCsvOption(flags.stack)
    : (existingGwConfig?.stacks ?? getAvailableStackIds());

  const platforms = flags.platforms !== undefined
    ? splitCsvOption(flags.platforms)
    : (existingGwConfig?.platforms ?? []);

  const result = applyOverlayToTarget({
    targetDir,
    stacks,
    platforms,
    force,
    dryRun,
    logger,
  });

  return { code: 0, ...result };
}
