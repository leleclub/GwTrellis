import { loadPackRegistry } from "../packs.mjs";
import { parseCliArgs } from "../utils/args.mjs";
import { createLogger } from "../utils/logger.mjs";

const PACKS_HELP = `用法: gw-trellis packs [list] [选项]

选项:
      --json     以 JSON 格式输出资产包目录
  -h, --help     显示帮助信息
`;

/**
 * Handle `gw-trellis packs list`.
 */
export async function packsCommand(argv, { logger = createLogger() } = {}) {
  const { flags, positionals } = parseCliArgs(argv, {
    booleanFlags: ["json", "help"],
    aliases: { h: "help" },
  });

  if (flags.help) {
    logger.info(PACKS_HELP);
    return { code: 0 };
  }

  const action = positionals[0] || "list";
  if (action !== "list") {
    throw new Error(`未知 packs 子命令 "${action}"，当前支持: list`);
  }

  const registry = loadPackRegistry();
  if (flags.json) {
    logger.info(JSON.stringify(registry, null, 2));
    return { code: 0, registry };
  }

  logger.info(`GwTrellis 内置资产包清单 (v${registry.version}):\n`);
  for (const pack of registry.packs) {
    logger.info(
      `  [${pack.category}] ${pack.id} -> ${pack.targetDir}\n    ${pack.title}: ${pack.description}`,
    );
  }
  return { code: 0, registry };
}
