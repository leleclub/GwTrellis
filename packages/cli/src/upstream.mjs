import { spawnSync } from "node:child_process";

const IS_WIN = process.platform === "win32";
const WIN_CMD_BINS = new Set(["trellis", "npx", "npm", "pnpm"]);

/**
 * Spawn a CLI binary safely across POSIX and Windows (handles `.cmd` shims without shell=true).
 */
export function spawnPlatformBinary(cmd, args = [], options = {}) {
  if (IS_WIN && WIN_CMD_BINS.has(cmd)) {
    const comspec = process.env.ComSpec || "cmd.exe";
    return spawnSync(comspec, ["/d", "/c", `${cmd}.cmd`, ...args], options);
  }
  return spawnSync(cmd, args, options);
}

/**
 * Detect whether global `trellis` CLI is installed, otherwise indicate npx fallback.
 */
export function detectUpstreamTrellis() {
  const probe = spawnPlatformBinary("trellis", ["--version"], {
    encoding: "utf8",
    stdio: "pipe",
  });

  if (probe.status === 0) {
    return {
      installed: true,
      command: "trellis",
      version: (probe.stdout || "").trim() || "unknown",
    };
  }

  return {
    installed: false,
    command: "npx",
    prefixArgs: ["--yes", "@mindfoldhq/trellis"],
    version: null,
  };
}

/**
 * Execute upstream `@mindfoldhq/trellis` command (`init`, `update`, etc.).
 */
export function runUpstreamCommand(subcommand, extraArgs = [], options = {}) {
  const cwd = options.cwd ?? process.cwd();
  const dryRun = Boolean(options.dryRun);
  const detected = detectUpstreamTrellis();

  const cmd = detected.command;
  const args = [
    ...(detected.prefixArgs ?? []),
    subcommand,
    ...extraArgs,
  ];
  const displayCommand = `${cmd} ${args.join(" ")}`.trim();

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      command: displayCommand,
      code: 0,
      message: `[dry-run] 将执行上游命令: ${displayCommand}`,
    };
  }

  const result = spawnPlatformBinary(cmd, args, {
    cwd,
    stdio: options.stdio ?? "inherit",
    encoding: "utf8",
  });

  if (result.error) {
    return {
      ok: false,
      command: displayCommand,
      code: result.status ?? 1,
      message: `执行上游命令失败 (${displayCommand}): ${result.error.message}`,
    };
  }

  if (result.status !== 0) {
    return {
      ok: false,
      command: displayCommand,
      code: result.status ?? 1,
      message: `上游命令退出码异常 (${result.status}): ${displayCommand}`,
    };
  }

  return {
    ok: true,
    command: displayCommand,
    code: 0,
    message: `上游命令执行完成: ${displayCommand}`,
  };
}
