import fs from "node:fs";
import path from "node:path";
import {
  GW_CONFIG_REL_PATH,
  PLATFORM_REGISTRY,
} from "../constants.mjs";
import { getAvailableStackIds, loadExampleGwConfig, validateStacks } from "../packs.mjs";
import { resolvePlatformId } from "../platforms.mjs";
import { runUpstreamCommand } from "../upstream.mjs";
import { parseCliArgs, splitCsvOption } from "../utils/args.mjs";
import { writeFileEnsuringDir } from "../utils/fs.mjs";
import { createLogger } from "../utils/logger.mjs";
import { applyOverlayToTarget } from "./sync.mjs";

const INIT_HELP = `用法: gw-trellis init [选项]

选项:
  -t, --target <dir>       目标仓库路径（默认当前目录）
  -s, --stack <list>       技术栈规范包，逗号分隔（默认 java-spring,vue-ts）
  -p, --platforms <list>   启用平台列表，逗号分隔（如 claude-code,cursor,codex）
  -u, --user <name>        透传给上游 trellis init 的开发者名称
      --skip-upstream      跳过调用官方 trellis init（离线/测试场景）
      --upstream-args <s>  额外透传给上游 trellis init 的参数字符串
  -f, --force              强制覆盖已有冲突托管文件
      --dry-run            预览将执行的变更，不实际写入磁盘
  -h, --help               显示帮助信息
`;

/**
 * Handle `gw-trellis init`: initialize upstream Trellis + apply GwTrellis overlay.
 */
export async function initCommand(argv, { logger = createLogger() } = {}) {
  const { flags } = parseCliArgs(argv, {
    valueFlags: ["target", "stack", "platforms", "user", "upstream-args"],
    booleanFlags: ["skip-upstream", "force", "dry-run", "help"],
    aliases: { t: "target", s: "stack", p: "platforms", u: "user", f: "force", h: "help" },
  });

  if (flags.help) {
    logger.info(INIT_HELP);
    return { code: 0 };
  }

  const targetDir = path.resolve(flags.target || process.cwd());
  const dryRun = Boolean(flags["dry-run"]);
  const force = Boolean(flags.force);

  const stacks = flags.stack !== undefined
    ? validateStacks(splitCsvOption(flags.stack))
    : getAvailableStackIds();

  const requestedPlatforms = [...new Set(
    splitCsvOption(flags.platforms).map((item) => {
      const id = resolvePlatformId(item);
      if (!id) {
        throw new Error(`未知平台 "${item}"`);
      }
      return id;
    }),
  )];

  if (!flags["skip-upstream"]) {
    const upstreamArgs = [];
    if (flags.user) {
      upstreamArgs.push("-u", flags.user);
    }
    for (const platformId of requestedPlatforms) {
      const cliFlag = PLATFORM_REGISTRY[platformId]?.cliFlag;
      if (cliFlag) {
        upstreamArgs.push(`--${cliFlag}`);
      }
    }
    if (flags["upstream-args"]) {
      upstreamArgs.push(...flags["upstream-args"].trim().split(/\s+/).filter(Boolean));
    }

    logger.step("调用官方 @mindfoldhq/trellis 初始化基础工作流...");
    const up = runUpstreamCommand("init", upstreamArgs, { cwd: targetDir, dryRun });
    if (!up.ok) {
      throw new Error(`${up.message}\n提示：若无网络或需跳过上游初始化，可追加 --skip-upstream。`);
    }
    logger.info(up.message);
  }

  // Seed `.trellis/gw-config.json` if missing
  const gwConfigPath = path.join(targetDir, GW_CONFIG_REL_PATH);
  let seededConfig = false;
  if (!fs.existsSync(gwConfigPath)) {
    const exampleConfig = loadExampleGwConfig();
    exampleConfig.stacks = stacks;
    exampleConfig.platforms = requestedPlatforms;
    if (!dryRun) {
      writeFileEnsuringDir(gwConfigPath, `${JSON.stringify(exampleConfig, null, 2)}\n`);
    }
    seededConfig = true;
    logger.step(`已生成团队配置文件 ${GW_CONFIG_REL_PATH}`);
  }

  const overlayResult = applyOverlayToTarget({
    targetDir,
    stacks,
    platforms: requestedPlatforms,
    force,
    dryRun,
    logger,
  });

  return {
    code: 0,
    seededConfig,
    ...overlayResult,
  };
}
