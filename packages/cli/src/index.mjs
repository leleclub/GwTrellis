import { GW_VERSION } from "./constants.mjs";
import { doctorCommand } from "./commands/doctor.mjs";
import { initCommand } from "./commands/init.mjs";
import { mrCommand } from "./commands/mr.mjs";
import { packsCommand } from "./commands/packs.mjs";
import { syncCommand } from "./commands/sync.mjs";
import { createLogger } from "./utils/logger.mjs";

const MAIN_HELP = `GwTrellis v${GW_VERSION} — 基于 mindfold-ai/Trellis 的团队 AI 研发规范叠加层 CLI

用法:
  gw-trellis <command> [options]

核心命令:
  init      初始化官方 Trellis 并注入团队 Spec、模板、Skills、Agents 与 Hooks
  sync      仅同步团队规范与资产包（安全增量更新，保护本地修改）
  update    先更新官方 Trellis 模板，再同步团队叠加层
  doctor    巡检环境依赖、托管清单完整性、Hooks 与集成环境变量
  packs     查看内置规范包、模板、Skills、Agents 与 Hooks 清单
  mr        校验分支规范并向 GitLab / Gitea 发起（或预览）Merge Request

全局选项:
  -h, --help      显示帮助信息
  -v, --version   显示版本号

示例:
  gw-trellis init --stack java-spring,vue-ts --platforms claude-code,cursor,codex
  gw-trellis sync
  gw-trellis doctor --strict
  gw-trellis packs list
`;

/**
 * Main CLI dispatcher. Returns numeric exit code.
 */
export async function runCli(argv = [], context = {}) {
  const logger = context.logger ?? createLogger();
  const [command, ...rest] = argv;

  if (!command || command === "-h" || command === "--help" || command === "help") {
    logger.info(MAIN_HELP);
    return 0;
  }

  if (command === "-v" || command === "--version") {
    logger.info(GW_VERSION);
    return 0;
  }

  switch (command) {
    case "init": {
      const res = await initCommand(rest, { logger });
      return res.code ?? 0;
    }
    case "sync": {
      const res = await syncCommand(rest, { logger, withUpstream: false });
      return res.code ?? 0;
    }
    case "update": {
      const res = await syncCommand(rest, { logger, withUpstream: true });
      return res.code ?? 0;
    }
    case "doctor": {
      const res = await doctorCommand(rest, { logger, env: context.env });
      return res.code ?? 0;
    }
    case "packs": {
      const res = await packsCommand(rest, { logger });
      return res.code ?? 0;
    }
    case "mr": {
      const res = await mrCommand(rest, { logger, env: context.env });
      return res.code ?? 0;
    }
    default:
      throw new Error(`未知命令 "${command}"。运行 "gw-trellis --help" 查看可用命令。`);
  }
}
