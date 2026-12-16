import fs from "node:fs";
import path from "node:path";
import {
  PLATFORM_IDS,
  PLATFORM_REGISTRY,
  UPSTREAM_HASHES_REL_PATH,
} from "./constants.mjs";
import { readJsonIfExists, toPosixPath } from "./utils/fs.mjs";

/**
 * Resolve a platform identifier by exact ID or upstream CLI flag alias.
 */
export function resolvePlatformId(nameOrFlag) {
  const normalized = String(nameOrFlag || "").trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  if (PLATFORM_REGISTRY[normalized]) {
    return normalized;
  }
  return PLATFORM_IDS.find((id) => {
    const entry = PLATFORM_REGISTRY[id];
    if (entry.cliFlag.toLowerCase() === normalized) {
      return true;
    }
    return Array.isArray(entry.aliases) &&
      entry.aliases.some((alias) => alias.toLowerCase() === normalized);
  }) ?? null;
}

/**
 * Detect configured AI platforms in targetDir via explicit list, upstream hashes, or config dirs.
 */
export function detectConfiguredPlatforms(targetDir, explicitPlatforms = []) {
  if (Array.isArray(explicitPlatforms) && explicitPlatforms.length > 0) {
    const resolved = [];
    for (const item of explicitPlatforms) {
      const id = resolvePlatformId(item);
      if (!id) {
        throw new Error(
          `未知平台 "${item}"。支持平台: ${PLATFORM_IDS.join(", ")}`,
        );
      }
      if (!resolved.includes(id)) {
        resolved.push(id);
      }
    }
    return resolved;
  }

  const detected = new Set();
  const hashesPath = path.join(targetDir, UPSTREAM_HASHES_REL_PATH);
  const hashes = readJsonIfExists(hashesPath);
  const hashKeys = hashes && typeof hashes === "object" ? Object.keys(hashes) : [];

  for (const id of PLATFORM_IDS) {
    const cfg = PLATFORM_REGISTRY[id];
    const probePaths = [cfg.configDir, cfg.skillsDir, cfg.agentsDir].filter(Boolean);

    const matchedHash = hashKeys.some((key) =>
      probePaths.some((dir) => key === dir || key.startsWith(`${dir}/`)),
    );
    if (matchedHash) {
      detected.add(id);
      continue;
    }

    const existsOnDisk = probePaths.some((rel) =>
      fs.existsSync(path.join(targetDir, rel)),
    );
    if (existsOnDisk) {
      detected.add(id);
    }
  }

  return [...detected];
}

/**
 * Parse YAML frontmatter and body from a Markdown skill or agent definition.
 */
export function parseMarkdownFrontmatter(markdownContent) {
  const normalized = String(markdownContent ?? "").replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: normalized.trim() };
  }

  const rawYaml = match[1];
  const body = match[2].trim();
  const meta = {};
  for (const line of rawYaml.split("\n")) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) {
      continue;
    }
    const key = kv[1].trim();
    let val = kv[2].trim();
    if (
      (val.startsWith("\"") && val.endsWith("\"")) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    meta[key] = val;
  }
  return { meta, body };
}

function escapeTomlBasicString(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, " ");
}

function escapeTomlMultilineString(value) {
  return String(value ?? "").replace(/"""/g, '""\\"');
}

/**
 * Convert a Markdown sub-agent definition into a Codex TOML agent profile.
 */
export function convertMarkdownAgentToCodexToml(markdownContent, fallbackName = "agent") {
  const { meta, body } = parseMarkdownFrontmatter(markdownContent);
  const name = escapeTomlBasicString(meta.name || fallbackName);
  const description = escapeTomlBasicString(
    meta.description || `GwTrellis agent: ${fallbackName}`,
  );
  const instructions = escapeTomlMultilineString(body);

  return [
    `name = "${name}"`,
    `description = "${description}"`,
    `developer_instructions = """`,
    instructions,
    `"""`,
    "",
  ].join("\n");
}

/**
 * Build target file map distributing skills and sub-agents across all detected platforms.
 */
export function buildPlatformDistributionFiles(skillsMap, agentsMap, detectedPlatforms = []) {
  const distributed = new Map();

  // Always write universal `.agents/skills/` and `.trellis/agents/`
  for (const [relPath, content] of skillsMap.entries()) {
    const normalized = toPosixPath(relPath);
    distributed.set(`.agents/skills/${normalized}`, content);
  }
  for (const [fileName, content] of agentsMap.entries()) {
    const normalized = toPosixPath(fileName);
    distributed.set(`.trellis/agents/${normalized}`, content);
  }

  for (const platformId of detectedPlatforms) {
    const cfg = PLATFORM_REGISTRY[platformId];
    if (!cfg) {
      continue;
    }

    if (cfg.skillsDir) {
      for (const [relPath, content] of skillsMap.entries()) {
        distributed.set(`${cfg.skillsDir}/${toPosixPath(relPath)}`, content);
      }
    }

    if (cfg.agentsDir) {
      for (const [fileName, content] of agentsMap.entries()) {
        const baseName = path.posix.basename(toPosixPath(fileName), ".md");
        if (cfg.agentFormat === "codex-toml") {
          distributed.set(
            `${cfg.agentsDir}/${baseName}.toml`,
            convertMarkdownAgentToCodexToml(content, baseName),
          );
        } else {
          const ext = cfg.agentExtension || ".md";
          distributed.set(`${cfg.agentsDir}/${baseName}${ext}`, content);
        }
      }
    }
  }

  return distributed;
}
