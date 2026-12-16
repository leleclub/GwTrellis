export const GW_HOOK_EVENTS = [
  "after_create",
  "after_start",
  "after_finish",
  "after_archive",
];

const BEGIN_MARKER = "# GW-TRELLIS:HOOKS:BEGIN";
const END_MARKER = "# GW-TRELLIS:HOOKS:END";

/**
 * Build canonical shell command for a GwTrellis task lifecycle event.
 */
export function buildHookCommand(event) {
  return `node ./.trellis/scripts/gw/on-task-event.mjs ${event}`;
}

function buildMarkedHooksBlock() {
  const lines = [BEGIN_MARKER, "hooks:"];
  for (const event of GW_HOOK_EVENTS) {
    lines.push(`  ${event}:`);
    lines.push(`    - "${buildHookCommand(event)}"`);
  }
  lines.push(END_MARKER);
  return lines.join("\n");
}

function hasTopLevelHooksKey(lines) {
  return lines.some((line) => /^hooks\s*:(\s*#.*)?$/.test(line));
}

function lineContainsEventCommand(line, event) {
  return line.includes("on-task-event.mjs") && line.includes(event);
}

/**
 * Idempotently merge GwTrellis task lifecycle hooks into `.trellis/config.yaml`.
 */
export function mergeConfigYamlHooks(existingContent = "") {
  const normalized = String(existingContent ?? "").replace(/\r\n/g, "\n");
  const markedBlock = buildMarkedHooksBlock();

  // Case 1: Existing GW-TRELLIS marked block -> replace cleanly in place
  const markerRegex = new RegExp(
    `${escapeRegex(BEGIN_MARKER)}[\\s\\S]*?${escapeRegex(END_MARKER)}`,
    "m",
  );
  if (markerRegex.test(normalized)) {
    const replaced = normalized.replace(markerRegex, markedBlock);
    return ensureTrailingNewline(replaced);
  }

  const lines = normalized ? normalized.split("\n") : [];

  // Case 2: No active top-level `hooks:` key -> append marked block
  if (!hasTopLevelHooksKey(lines)) {
    const trimmed = normalized.replace(/\n+$/, "");
    if (!trimmed) {
      return `${markedBlock}\n`;
    }
    return `${trimmed}\n\n${markedBlock}\n`;
  }

  // Case 3: Active top-level `hooks:` exists -> merge missing event commands non-destructively
  const hooksStartIdx = lines.findIndex((line) => /^hooks\s*:(\s*#.*)?$/.test(line));
  let hooksEndIdx = lines.length;
  for (let i = hooksStartIdx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\S/.test(line) && !line.startsWith("#")) {
      hooksEndIdx = i;
      break;
    }
  }

  const beforeHooks = lines.slice(0, hooksStartIdx + 1);
  const hooksBody = lines.slice(hooksStartIdx + 1, hooksEndIdx);
  const afterHooks = lines.slice(hooksEndIdx);

  // Strip trailing empty lines from hooksBody to insert cleanly
  while (hooksBody.length > 0 && hooksBody[hooksBody.length - 1].trim() === "") {
    hooksBody.pop();
  }

  // Parse existing event subsections inside hooksBody
  const updatedBody = [...hooksBody];
  for (const event of GW_HOOK_EVENTS) {
    const eventRegex = new RegExp(`^(\\s*)${escapeRegex(event)}\\s*:(.*)$`);
    const eventIdx = updatedBody.findIndex((line) => eventRegex.test(line));
    const cmdLine = `    - "${buildHookCommand(event)}"`;

    if (eventIdx === -1) {
      updatedBody.push(`  ${event}:`);
      updatedBody.push(cmdLine);
      continue;
    }

    const match = updatedBody[eventIdx].match(eventRegex);
    const eventIndentLen = match[1].length;
    const inlineRest = match[2].trim();

    // Handle inline empty array like `after_create: []`
    if (inlineRest === "[]") {
      updatedBody[eventIdx] = `${match[1]}${event}:`;
      updatedBody.splice(eventIdx + 1, 0, cmdLine);
      continue;
    }

    // Find extent of this event's list items
    let eventEnd = updatedBody.length;
    let alreadyPresent = false;
    for (let j = eventIdx + 1; j < updatedBody.length; j += 1) {
      const candidate = updatedBody[j];
      const trimmed = candidate.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }
      const indentLen = candidate.match(/^(\s*)/)[1].length;
      if (indentLen <= eventIndentLen && !trimmed.startsWith("-")) {
        eventEnd = j;
        break;
      }
      if (lineContainsEventCommand(candidate, event)) {
        alreadyPresent = true;
      }
    }

    if (!alreadyPresent) {
      // Insert before trailing blank/comment lines of that event block
      let insertAt = eventEnd;
      while (insertAt > eventIdx + 1 && updatedBody[insertAt - 1].trim() === "") {
        insertAt -= 1;
      }
      updatedBody.splice(insertAt, 0, cmdLine);
    }
  }

  const mergedLines = [...beforeHooks, ...updatedBody];
  if (afterHooks.length > 0) {
    mergedLines.push("");
    mergedLines.push(...afterHooks);
  }
  return ensureTrailingNewline(mergedLines.join("\n"));
}

/**
 * Check whether config.yaml has all 4 GwTrellis task lifecycle hooks registered.
 */
export function hasAllGwHooks(configYamlContent = "") {
  const lines = String(configYamlContent ?? "").split(/\r?\n/);
  const activeLines = lines.filter((line) => !line.trim().startsWith("#"));
  const activeText = activeLines.join("\n");
  return GW_HOOK_EVENTS.every(
    (event) => activeText.includes("on-task-event.mjs") && activeText.includes(event),
  );
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function ensureTrailingNewline(text) {
  return text.endsWith("\n") ? text : `${text}\n`;
}
