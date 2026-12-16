import path from "node:path";
import {
  readFileIfExists,
  readJsonIfExists,
  sha256,
  toPosixPath,
  writeFileEnsuringDir,
} from "./utils/fs.mjs";

export const MANIFEST_REL_PATH = ".trellis/.gw-manifest.json";

/**
 * Load GwTrellis manifest file from target project, or return empty baseline.
 */
export function loadManifest(targetDir) {
  const fullPath = path.join(targetDir, MANIFEST_REL_PATH);
  const existing = readJsonIfExists(fullPath);
  if (existing && typeof existing === "object" && existing.files && typeof existing.files === "object") {
    return existing;
  }
  return {
    version: "0.1.0",
    updatedAt: null,
    files: {},
  };
}

/**
 * Apply desired overlay files to targetDir using manifest hash conflict protection.
 */
export function applyManagedFiles(targetDir, desiredFilesMap, options = {}) {
  const force = Boolean(options.force);
  const dryRun = Boolean(options.dryRun);
  const version = options.version ?? "0.1.0";

  const manifest = loadManifest(targetDir);
  const nextFiles = { ...manifest.files };

  const summary = {
    created: [],
    updated: [],
    unchanged: [],
    skippedConflicts: [],
  };

  const sortedPaths = [...desiredFilesMap.keys()].map(toPosixPath).sort();
  for (const relPath of sortedPaths) {
    const desiredContent = desiredFilesMap.get(relPath);
    const desiredHash = sha256(desiredContent);
    const fullPath = path.join(targetDir, relPath);
    const existingContent = readFileIfExists(fullPath);

    if (existingContent === null) {
      if (!dryRun) {
        writeFileEnsuringDir(fullPath, desiredContent);
      }
      nextFiles[relPath] = desiredHash;
      summary.created.push(relPath);
      continue;
    }

    const diskHash = sha256(existingContent);
    if (diskHash === desiredHash) {
      nextFiles[relPath] = desiredHash;
      summary.unchanged.push(relPath);
      continue;
    }

    const recordedHash = manifest.files[relPath];
    const canSafeOverwrite = force || (Boolean(recordedHash) && diskHash === recordedHash);
    if (canSafeOverwrite) {
      if (!dryRun) {
        writeFileEnsuringDir(fullPath, desiredContent);
      }
      nextFiles[relPath] = desiredHash;
      summary.updated.push(relPath);
    } else {
      summary.skippedConflicts.push(relPath);
    }
  }

  if (!dryRun) {
    const updatedManifest = {
      version,
      updatedAt: new Date().toISOString(),
      files: nextFiles,
    };
    writeFileEnsuringDir(
      path.join(targetDir, MANIFEST_REL_PATH),
      `${JSON.stringify(updatedManifest, null, 2)}\n`,
    );
  }

  return summary;
}
