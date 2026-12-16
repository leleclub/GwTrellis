import fs from "node:fs";
import path from "node:path";
import { GW_CONFIG_REL_PATH } from "../constants.mjs";
import { loadManifest, MANIFEST_REL_PATH } from "../manifest.mjs";
import { detectConfiguredPlatforms } from "../platforms.mjs";
import { detectUpstreamTrellis, spawnPlatformBinary } from "../upstream.mjs";
import { parseCliArgs } from "../utils/args.mjs";
import { readFileIfExists, readJsonIfExists, sha256 } from "../utils/fs.mjs";
import { createLogger } from "../utils/logger.mjs";
import { hasWorkflowAddendum } from "../workflow-inject.mjs";
import { hasAllGwHooks } from "../yaml-hooks.mjs";

const DOCTOR_HELP = `用法: gw-trellis doctor [选项]

选项:
  -t, --target <dir>   目标仓库路径（默认当前目录）
      --strict         遇到配置或清单完整性告警时返回非零退出码
      --json           以 JSON 格式输出巡检报告
  -h, --help           显示帮助信息
`;

function probeBinary(cmd, args = ["--version"]) {
  const res = spawnPlatformBinary(cmd, args, {
    encoding: "utf8",
    stdio: "pipe",
  });
  if (res.status !== 0) {
    return { available: false, output: "" };
  }
  const text = `${res.stdout || ""}${res.stderr || ""}`.trim().split(/\r?\n/)[0] || "";
  return { available: true, output: text };
}

function checkIntegrationEnv(name, cfg, keys, env) {
  if (!cfg?.enabled) {
    return { name, enabled: false, status: "disabled", missingEnv: [] };
  }
  const missingEnv = [];
  for (const keyField of keys) {
    const envVarName = cfg[keyField];
    if (envVarName && !env[envVarName]) {
      missingEnv.push(envVarName);
    }
  }
  return {
    name,
    enabled: true,
    provider: cfg.provider || "unknown",
    status: missingEnv.length === 0 ? "ready" : "missing_env",
    missingEnv,
  };
}

/**
 * Inspect target project and runtime environment health for GwTrellis.
 */
export async function doctorCommand(argv, { logger = createLogger(), env = process.env } = {}) {
  const { flags } = parseCliArgs(argv, {
    valueFlags: ["target"],
    booleanFlags: ["strict", "json", "help"],
    aliases: { t: "target", h: "help" },
  });

  if (flags.help) {
    logger.info(DOCTOR_HELP);
    return { code: 0 };
  }

  const targetDir = path.resolve(flags.target || process.cwd());
  const strict = Boolean(flags.strict);

  const nodeMajor = Number(process.versions.node.split(".")[0]);
  const gitProbe = probeBinary("git");
  const pythonProbe = probeBinary("python").available
    ? probeBinary("python")
    : probeBinary("python3");
  const upstream = detectUpstreamTrellis();

  const trellisDirExists = fs.existsSync(path.join(targetDir, ".trellis"));
  const gwConfigPath = path.join(targetDir, GW_CONFIG_REL_PATH);
  let gwConfig = null;
  let gwConfigValid = false;
  let gwConfigError = null;
  if (fs.existsSync(gwConfigPath)) {
    try {
      gwConfig = readJsonIfExists(gwConfigPath);
      gwConfigValid = Boolean(gwConfig && typeof gwConfig === "object");
    } catch (err) {
      gwConfigError = err.message;
    }
  }

  const manifestPath = path.join(targetDir, MANIFEST_REL_PATH);
  const manifestExists = fs.existsSync(manifestPath);
  const manifest = loadManifest(targetDir);
  const missingFiles = [];
  const driftedFiles = [];
  for (const [relPath, expectedHash] of Object.entries(manifest.files || {})) {
    const content = readFileIfExists(path.join(targetDir, relPath));
    if (content === null) {
      missingFiles.push(relPath);
    } else if (sha256(content) !== expectedHash) {
      driftedFiles.push(relPath);
    }
  }

  const configYamlContent = readFileIfExists(path.join(targetDir, ".trellis", "config.yaml")) ?? "";
  const hooksRegistered = hasAllGwHooks(configYamlContent);

  const workflowContent = readFileIfExists(path.join(targetDir, ".trellis", "workflow.md")) ?? "";
  const workflowInjected = hasWorkflowAddendum(workflowContent);

  const detectedPlatforms = detectConfiguredPlatforms(
    targetDir,
    Array.isArray(gwConfig?.platforms) ? gwConfig.platforms : [],
  );

  const integrations = [
    checkIntegrationEnv("notify", gwConfig?.integrations?.notify, ["webhookEnv"], env),
    checkIntegrationEnv("issueTracker", gwConfig?.integrations?.issueTracker, ["tokenEnv"], env),
    checkIntegrationEnv("gitPlatform", gwConfig?.integrations?.gitPlatform, ["tokenEnv"], env),
  ];

  const errors = [];
  const warnings = [];

  if (nodeMajor < 18) errors.push(`Node.js 版本过低 (${process.versions.node})，要求 >= 18`);
  if (!gitProbe.available) warnings.push("未检测到 Git CLI");
  if (!pythonProbe.available) warnings.push("未检测到 Python（官方 Trellis 原生脚本需 Python >= 3.9）");
  if (!upstream.installed) warnings.push("未全局安装 @mindfoldhq/trellis，运行时将回退 npx");
  if (!trellisDirExists) errors.push("目标目录缺少 .trellis/ 目录，请先执行 gw-trellis init");
  if (!fs.existsSync(gwConfigPath)) {
    errors.push(`缺少 ${GW_CONFIG_REL_PATH}`);
  } else if (!gwConfigValid) {
    errors.push(`${GW_CONFIG_REL_PATH} JSON 解析失败: ${gwConfigError}`);
  }
  if (!manifestExists) {
    errors.push(`缺少托管清单 ${MANIFEST_REL_PATH}`);
  }
  if (missingFiles.length > 0) {
    const msg = `有 ${missingFiles.length} 个托管文件缺失（可执行 gw-trellis sync 恢复）`;
    if (strict) errors.push(msg);
    else warnings.push(msg);
  }
  if (driftedFiles.length > 0) {
    warnings.push(`有 ${driftedFiles.length} 个托管文件存在本地修改（drift）`);
  }
  if (!hooksRegistered) {
    warnings.push(".trellis/config.yaml 尚未完整注册 4 个 GwTrellis 生命周期钩子");
  }
  if (!workflowInjected) {
    warnings.push(".trellis/workflow.md 尚未注入 GwTrellis 规范补充段");
  }
  for (const item of integrations) {
    if (item.status === "missing_env") {
      warnings.push(`已启用 ${item.name} (${item.provider}) 但缺少环境变量: ${item.missingEnv.join(", ")}`);
    }
  }

  const report = {
    ok: errors.length === 0,
    strict,
    targetDir,
    runtime: {
      node: process.versions.node,
      git: gitProbe.available ? gitProbe.output : null,
      python: pythonProbe.available ? pythonProbe.output : null,
      upstreamTrellis: upstream.installed ? upstream.version : "npx-fallback",
    },
    project: {
      trellisDirExists,
      gwConfigValid,
      manifestTrackedCount: Object.keys(manifest.files || {}).length,
      missingFiles,
      driftedFiles,
      hooksRegistered,
      workflowInjected,
      detectedPlatforms,
    },
    integrations,
    errors,
    warnings,
  };

  if (flags.json) {
    logger.info(JSON.stringify(report, null, 2));
  } else {
    logger.info(`=== GwTrellis 巡检报告 (${targetDir}) ===`);
    logger.info(`Node.js: ${report.runtime.node}`);
    logger.info(`Git: ${report.runtime.git || "未检测到"}`);
    logger.info(`Python: ${report.runtime.python || "未检测到"}`);
    logger.info(`上游 Trellis: ${report.runtime.upstreamTrellis}`);
    logger.info(`托管文件数: ${report.project.manifestTrackedCount} (缺失 ${missingFiles.length} / 本地改动 ${driftedFiles.length})`);
    logger.info(`已适配平台: ${detectedPlatforms.length > 0 ? detectedPlatforms.join(", ") : "无额外平台目录（仅通用根目录）"}`);
    logger.info(`Hook 注册: ${hooksRegistered ? "正常" : "未完整注册"} | Workflow 补充段: ${workflowInjected ? "正常" : "未注入"}`);
    for (const item of integrations) {
      if (!item.enabled) {
        logger.info(`集成 [${item.name}]: 未启用`);
      } else if (item.status === "ready") {
        logger.info(`集成 [${item.name}:${item.provider}]: 就绪（环境变量已配置）`);
      } else {
        logger.warn(`集成 [${item.name}:${item.provider}]: 缺少环境变量 ${item.missingEnv.join(", ")}`);
      }
    }
    for (const err of errors) logger.error(err);
    for (const warn of warnings) logger.warn(warn);
    if (errors.length === 0 && warnings.length === 0) {
      logger.success("所有检查项均通过。");
    }
  }

  const exitCode = errors.length > 0 && (strict || !trellisDirExists || !gwConfigValid) ? 1 : 0;
  return { code: exitCode, report };
}
