import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Convert Windows/platform file paths to POSIX forward-slash format.
 */
export function toPosixPath(filePath) {
  return String(filePath).replace(/\\/g, "/");
}

/**
 * Compute hex SHA-256 hash of UTF-8 text content.
 */
export function sha256(content) {
  return crypto.createHash("sha256").update(content, "utf8").digest("hex");
}

/**
 * Read a UTF-8 file if it exists, otherwise return null.
 */
export function readFileIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  return fs.readFileSync(filePath, "utf8");
}

/**
 * Read and parse a JSON file if it exists, otherwise return null.
 */
export function readJsonIfExists(filePath) {
  const raw = readFileIfExists(filePath);
  if (raw === null) {
    return null;
  }
  return JSON.parse(raw.replace(/^\uFEFF/, ""));
}

/**
 * Write UTF-8 content to a path, creating parent directories as needed.
 */
export function writeFileEnsuringDir(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

/**
 * Recursively collect all files under rootDir with deterministic POSIX relative paths.
 */
export function walkFiles(rootDir) {
  if (!fs.existsSync(rootDir)) {
    return [];
  }
  const results = [];

  function visit(currentDir, prefix) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        visit(fullPath, relPath);
      } else if (entry.isFile()) {
        results.push({
          relPath: toPosixPath(relPath),
          content: fs.readFileSync(fullPath, "utf8"),
        });
      }
    }
  }

  visit(rootDir, "");
  return results;
}

/**
 * Map all files under a source file or directory into a target POSIX path prefix.
 */
export function collectDirectoryMap(sourcePath, targetPrefix, fileMap = new Map()) {
  if (!fs.existsSync(sourcePath)) {
    return fileMap;
  }
  const stat = fs.statSync(sourcePath);
  const normalizedPrefix = toPosixPath(targetPrefix).replace(/\/+$/, "");

  if (stat.isFile()) {
    fileMap.set(normalizedPrefix, fs.readFileSync(sourcePath, "utf8"));
    return fileMap;
  }

  for (const { relPath, content } of walkFiles(sourcePath)) {
    const destPath = normalizedPrefix ? `${normalizedPrefix}/${relPath}` : relPath;
    fileMap.set(toPosixPath(destPath), content);
  }
  return fileMap;
}
