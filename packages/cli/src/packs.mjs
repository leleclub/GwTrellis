import path from "node:path";
import { PACKS_ROOT } from "./constants.mjs";
import { collectDirectoryMap, readJsonIfExists, walkFiles } from "./utils/fs.mjs";
import { buildPlatformDistributionFiles } from "./platforms.mjs";

/**
 * Load pack catalog from `packs/registry.json`.
 */
export function loadPackRegistry() {
  const registryPath = path.join(PACKS_ROOT, "registry.json");
  const registry = readJsonIfExists(registryPath);
  if (!registry || !Array.isArray(registry.packs)) {
    throw new Error(`无法读取 packs 清单: ${registryPath}`);
  }
  return registry;
}

/**
 * Return list of available optional tech-stack spec pack IDs.
 */
export function getAvailableStackIds(registry = loadPackRegistry()) {
  return registry.packs
    .filter((p) => p.category === "specs" && p.id !== "common")
    .map((p) => p.id);
}

/**
 * Validate requested stack pack IDs against registry.
 */
export function validateStacks(stacks, registry = loadPackRegistry()) {
  const validStacks = getAvailableStackIds(registry);
  for (const stack of stacks) {
    if (!validStacks.includes(stack)) {
      throw new Error(
        `未知技术栈规范包 "${stack}"。可选值: ${validStacks.join(", ")}`,
      );
    }
  }
  return stacks;
}

/**
 * Collect all overlay files for selected stacks and detected AI platforms.
 */
export function collectOverlayFiles({ stacks = [], platforms = [] } = {}) {
  const registry = loadPackRegistry();
  validateStacks(stacks, registry);

  const fileMap = new Map();
  const skillsMap = new Map();
  const agentsMap = new Map();

  for (const pack of registry.packs) {
    const sourcePath = path.join(PACKS_ROOT, pack.sourceDir);

    if (pack.category === "specs") {
      if (pack.id !== "common" && !stacks.includes(pack.id)) {
        continue;
      }
      collectDirectoryMap(sourcePath, pack.targetDir, fileMap);
      continue;
    }

    if (pack.category === "workflow" || pack.category === "hooks") {
      collectDirectoryMap(sourcePath, pack.targetDir, fileMap);
      continue;
    }

    if (pack.category === "skills") {
      for (const { relPath, content } of walkFiles(sourcePath)) {
        skillsMap.set(`${pack.id}/${relPath}`, content);
      }
      continue;
    }

    if (pack.category === "agents") {
      collectDirectoryMap(sourcePath, path.posix.basename(pack.targetDir), agentsMap);
    }
  }

  const distributed = buildPlatformDistributionFiles(
    skillsMap,
    agentsMap,
    platforms,
  );
  for (const [relPath, content] of distributed.entries()) {
    fileMap.set(relPath, content);
  }

  return fileMap;
}

/**
 * Read the default `gw-config.example.json` template from packs/hooks.
 */
export function loadExampleGwConfig() {
  const examplePath = path.join(PACKS_ROOT, "hooks", "gw-config.example.json");
  const parsed = readJsonIfExists(examplePath);
  if (!parsed) {
    throw new Error(`缺少默认配置模板: ${examplePath}`);
  }
  return parsed;
}
