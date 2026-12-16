const DEFAULT_BRANCH_PATTERN = "^(feat|fix|hotfix|refactor|chore|docs)/[A-Za-z0-9._-]+$";

/**
 * Validate branch name against configured regular expression.
 */
export function validateBranchName(branch, pattern = DEFAULT_BRANCH_PATTERN) {
  if (typeof branch !== "string" || !branch.trim()) {
    return { valid: false, reason: "分支名称为空" };
  }

  let regex;
  const effectivePattern = pattern || DEFAULT_BRANCH_PATTERN;
  try {
    regex = new RegExp(effectivePattern);
  } catch {
    return { valid: false, reason: `无效的分支正则配置: ${effectivePattern}` };
  }

  const trimmed = branch.trim();
  if (trimmed === "main" || trimmed === "master") {
    return {
      valid: false,
      reason: `禁止直接在受保护分支 ${trimmed} 上开发，请切换至特性分支`,
    };
  }

  if (!regex.test(trimmed)) {
    return {
      valid: false,
      reason: `分支名 "${trimmed}" 不符合规范 ${effectivePattern}`,
    };
  }

  return { valid: true };
}

/**
 * Build Merge Request / Pull Request payload for GitLab or Gitea.
 */
export function buildMrPayload(config, task = {}, branch, prdSummary = "", env = process.env) {
  const provider = config.provider || "gitlab";
  const baseUrl = String(config.baseUrl || "").replace(/\/+$/, "");
  const projectId = String(config.projectId || "");
  const targetBranch = config.targetBranch || task.baseBranch || "main";
  const tokenEnv = config.tokenEnv || "GW_GIT_TOKEN";
  const token = env[tokenEnv] || "";

  const titlePrefix = task.issueId ? `[${task.issueId}] ` : "";
  const title = `${titlePrefix}${task.title || task.name || branch}`.trim();
  const descriptionParts = [
    prdSummary ? `## 需求摘要\n\n${prdSummary.trim()}` : "",
    "## 合并门禁自检",
    "- [ ] 已对照 `.trellis/templates/gw/review-checklist.zh.md` 完成自查",
    "- [ ] 单元测试、Lint 与类型检查全部通过",
  ].filter(Boolean);
  const description = descriptionParts.join("\n\n");

  if (provider === "gitlab") {
    return {
      provider,
      url: `${baseUrl}/api/v4/projects/${encodeURIComponent(projectId)}/merge_requests`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "PRIVATE-TOKEN": token } : {}),
      },
      body: {
        source_branch: branch,
        target_branch: targetBranch,
        title,
        description,
        remove_source_branch: true,
      },
    };
  }

  if (provider === "gitea") {
    const cleanRepoPath = projectId.replace(/^\/+|\/+$/g, "");
    return {
      provider,
      url: `${baseUrl}/api/v1/repos/${cleanRepoPath}/pulls`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `token ${token}` } : {}),
      },
      body: {
        head: branch,
        base: targetBranch,
        title,
        body: description,
      },
    };
  }

  throw new Error(`Unsupported gitPlatform provider: ${provider}`);
}

/**
 * Create a Merge Request / Pull Request on GitLab or Gitea (supports dryRun).
 */
export async function createMergeRequest(config = {}, options = {}) {
  const env = options.env ?? process.env;
  const branch = options.branch || options.task?.branch || "";
  const branchCheck = validateBranchName(branch, config.branchPattern);
  if (!branchCheck.valid && !options.allowInvalidBranch) {
    return {
      ok: false,
      error: branchCheck.reason,
    };
  }

  const dryRun = Boolean(options.dryRun ?? config.dryRun ?? !config.enabled);
  const payloadSpec = buildMrPayload(
    config,
    options.task,
    branch,
    options.prdSummary || "",
    env,
  );

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      branchValid: branchCheck.valid,
      request: {
        ...payloadSpec,
        headers: redactHeaders(payloadSpec.headers),
      },
    };
  }

  if (!config.baseUrl || !config.projectId) {
    return {
      ok: false,
      error: "gitPlatform.baseUrl 与 gitPlatform.projectId 不能为空",
    };
  }

  const tokenEnv = config.tokenEnv || "GW_GIT_TOKEN";
  if (!env[tokenEnv]) {
    return {
      ok: false,
      error: `缺少环境变量 ${tokenEnv}，无法调用代码平台 API`,
    };
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const response = await fetchImpl(payloadSpec.url, {
    method: payloadSpec.method,
    headers: payloadSpec.headers,
    body: JSON.stringify(payloadSpec.body),
  });

  const responseText = await response.text();
  let parsed = null;
  try {
    parsed = responseText ? JSON.parse(responseText) : null;
  } catch {
    parsed = { raw: responseText };
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: `代码平台接口返回 HTTP ${response.status}: ${responseText}`,
    };
  }

  return {
    ok: true,
    dryRun: false,
    status: response.status,
    url: parsed?.web_url || parsed?.html_url || parsed?.url || null,
    data: parsed,
  };
}

function redactHeaders(headers) {
  const safe = {};
  for (const [k, v] of Object.entries(headers || {})) {
    const lower = k.toLowerCase();
    if (lower === "authorization" || lower === "private-token") {
      safe[k] = "<REDACTED>";
    } else {
      safe[k] = v;
    }
  }
  return safe;
}
