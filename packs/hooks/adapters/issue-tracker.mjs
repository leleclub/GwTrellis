const DEFAULT_ISSUE_PATTERN = "([A-Z]+-\\d+|#\\d+)";

/**
 * Extract unique issue IDs from task metadata and optional PRD text.
 */
export function extractIssueIds(task = {}, pattern = DEFAULT_ISSUE_PATTERN) {
  const candidates = [];

  if (typeof task.issueId === "string" && task.issueId.trim()) {
    candidates.push(task.issueId.trim());
  }
  if (Array.isArray(task.issueIds)) {
    for (const id of task.issueIds) {
      if (typeof id === "string" && id.trim()) {
        candidates.push(id.trim());
      }
    }
  }

  const textParts = [
    task.title,
    task.name,
    task.slug,
    task.branch,
    task.description,
    task.prdText,
  ].filter((v) => typeof v === "string" && v.length > 0);

  if (textParts.length > 0) {
    let regex;
    try {
      regex = new RegExp(pattern || DEFAULT_ISSUE_PATTERN, "g");
    } catch {
      regex = new RegExp(DEFAULT_ISSUE_PATTERN, "g");
    }
    const combined = textParts.join("\n");
    for (const match of combined.matchAll(regex)) {
      if (match[1] || match[0]) {
        candidates.push((match[1] || match[0]).trim());
      }
    }
  }

  return [...new Set(candidates)];
}

/**
 * Build an HTTP request specification for ZenTao, Jira, or a custom issue tracker.
 */
export function buildIssueSyncRequest(config, event, task = {}, issueIds = [], env = process.env) {
  const provider = config.provider || "zentao";
  const baseUrl = String(config.baseUrl || "").replace(/\/+$/, "");
  const tokenEnv = config.tokenEnv || "GW_ISSUE_TOKEN";
  const token = env[tokenEnv] || "";
  const primaryIssue = issueIds[0] || "";

  const statusMap = {
    after_create: "todo",
    after_start: "doing",
    after_finish: "resolved",
    after_archive: "closed",
  };
  const mappedStatus = statusMap[event] || task.status || "updated";

  if (provider === "zentao") {
    const numericId = primaryIssue.replace(/^[A-Z]+-|^#/i, "");
    return {
      provider,
      url: `${baseUrl}/api.php/v1/stories/${encodeURIComponent(numericId || primaryIssue)}`,
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Token: token } : {}),
      },
      body: {
        status: mappedStatus,
        comment: `[GwTrellis] ${event} - ${task.title || task.name || ""}`.trim(),
        branch: task.branch || undefined,
      },
    };
  }

  if (provider === "jira") {
    return {
      provider,
      url: `${baseUrl}/rest/api/3/issue/${encodeURIComponent(primaryIssue)}/comment`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: {
        body: {
          type: "doc",
          version: 1,
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: `[GwTrellis] Event: ${event} | Status: ${mappedStatus} | Branch: ${task.branch || "-"}`,
                },
              ],
            },
          ],
        },
      },
    };
  }

  if (provider === "custom") {
    return {
      provider,
      url: `${baseUrl}/api/trellis/task-events`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: {
        event,
        issueIds,
        mappedStatus,
        task: {
          name: task.name || task.slug || "",
          title: task.title || "",
          status: task.status || "",
          branch: task.branch || "",
        },
      },
    };
  }

  throw new Error(`Unsupported issueTracker provider: ${provider}`);
}

/**
 * Sync Trellis task lifecycle events back to configured issue tracker.
 */
export async function syncIssueTracker(config, event, task, runtime = {}) {
  if (!config?.enabled) {
    return { skipped: true, reason: "disabled" };
  }

  const events = Array.isArray(config.events) ? config.events : [];
  if (events.length > 0 && !events.includes(event)) {
    return { skipped: true, reason: "event_filtered" };
  }

  const issueIds = extractIssueIds(task, config.issuePattern);
  if (issueIds.length === 0) {
    return { skipped: true, reason: "no_issue_ids" };
  }

  const env = runtime.env ?? process.env;
  const dryRun = Boolean(runtime.dryRun ?? config.dryRun);
  const requestSpec = buildIssueSyncRequest(config, event, task, issueIds, env);

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      issueIds,
      request: {
        ...requestSpec,
        headers: redactAuthHeaders(requestSpec.headers),
      },
    };
  }

  if (!config.baseUrl) {
    return { skipped: true, reason: "missing_baseUrl", issueIds };
  }

  const tokenEnv = config.tokenEnv || "GW_ISSUE_TOKEN";
  if (!env[tokenEnv]) {
    return { skipped: true, reason: `missing_env:${tokenEnv}`, issueIds };
  }

  const fetchImpl = runtime.fetchImpl ?? globalThis.fetch;
  const response = await fetchImpl(requestSpec.url, {
    method: requestSpec.method,
    headers: requestSpec.headers,
    body: JSON.stringify(requestSpec.body),
  });

  if (!response.ok) {
    throw new Error(`Issue tracker sync failed with HTTP ${response.status}`);
  }

  return { ok: true, dryRun: false, issueIds, status: response.status };
}

function redactAuthHeaders(headers) {
  const safe = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (k.toLowerCase() === "authorization" || k.toLowerCase() === "token") {
      safe[k] = "<REDACTED>";
    } else {
      safe[k] = v;
    }
  }
  return safe;
}
