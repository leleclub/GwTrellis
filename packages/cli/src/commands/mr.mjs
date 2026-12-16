import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createMergeRequest } from "../../../../packs/hooks/adapters/git-platform.mjs";
import { GW_CONFIG_REL_PATH } from "../constants.mjs";
import { parseCliArgs } from "../utils/args.mjs";
import { readFileIfExists, readJsonIfExists } from "../utils/fs.mjs";
import { createLogger } from "../utils/logger.mjs";

const MR_HELP = `用法: gw-trellis mr [选项]

选项:
  -t, --target <dir>          目标仓库路径（默认当前目录）
  -b, --branch <name>         源分支名（默认读取当前 git 分支）
      --title <text>          自定义 MR 标题
      --task <path>           指定任务目录或 task.json 路径（附带 prd.md 摘要）
      --allow-invalid-branch  跳过分支命名规范阻断
      --dry-run               仅预览请求地址与载荷，不实际提交
  -h, --help                  显示帮助信息
`;

function resolveCurrentBranch(cwd) {
  const res = spawnSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
  if (res.status !== 0) {
    return "";
  }
  return (res.stdout || "").trim();
}

function loadTaskAndPrd(taskInput) {
  if (!taskInput) {
    return { task: {}, prdSummary: "" };
  }
  const resolved = path.resolve(taskInput);
  const taskJsonPath = fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()
    ? path.join(resolved, "task.json")
    : resolved;
  const task = readJsonIfExists(taskJsonPath) || {};
  const prdPath = path.join(path.dirname(taskJsonPath), "prd.md");
  const prdRaw = readFileIfExists(prdPath) || "";
  const prdSummary = prdRaw.slice(0, 800).trim();
  return { task, prdSummary };
}

/**
 * Handle `gw-trellis mr`: validate branch and create/preview Merge Request on GitLab/Gitea.
 */
export async function mrCommand(argv, { logger = createLogger(), env = process.env } = {}) {
  const { flags } = parseCliArgs(argv, {
    valueFlags: ["target", "branch", "title", "task"],
    booleanFlags: ["dry-run", "allow-invalid-branch", "help"],
    aliases: { t: "target", b: "branch", h: "help" },
  });

  if (flags.help) {
    logger.info(MR_HELP);
    return { code: 0 };
  }

  const targetDir = path.resolve(flags.target || process.cwd());
  const gwConfig = readJsonIfExists(path.join(targetDir, GW_CONFIG_REL_PATH)) || {};
  const gitCfg = gwConfig.integrations?.gitPlatform || {};

  const branch = flags.branch || resolveCurrentBranch(targetDir);
  if (!branch) {
    throw new Error("无法获取当前 Git 分支，请通过 --branch 显式指定源分支");
  }

  const { task, prdSummary } = loadTaskAndPrd(flags.task);
  if (flags.title) {
    task.title = flags.title;
  }

  const tokenEnv = gitCfg.tokenEnv || "GW_GIT_TOKEN";
  const shouldDryRun = Boolean(flags["dry-run"] || !gitCfg.enabled || !env[tokenEnv]);
  if (shouldDryRun && !flags["dry-run"]) {
    logger.warn("gitPlatform 未启用或缺少访问令牌环境变量，已自动切换为 --dry-run 预览模式。");
  }

  const result = await createMergeRequest(gitCfg, {
    branch,
    task,
    prdSummary,
    dryRun: shouldDryRun,
    allowInvalidBranch: Boolean(flags["allow-invalid-branch"]),
    env,
  });

  if (!result.ok) {
    throw new Error(result.error || "创建 MR 失败");
  }

  if (result.dryRun) {
    logger.success("MR 请求预览 [dry-run]:");
    logger.info(JSON.stringify(result.request, null, 2));
  } else {
    logger.success(`MR 创建成功: ${result.url || "(无返回链接)"}`);
  }

  return { code: 0, result };
}
