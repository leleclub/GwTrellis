import crypto from "node:crypto";

const EVENT_LABELS = {
  after_create: "任务已创建",
  after_start: "任务已启动",
  after_finish: "任务已完成",
  after_archive: "任务已归档",
};

/**
 * Compute HMAC-SHA256 signature for Feishu or DingTalk webhook bots.
 */
export function computeWebhookSignature(provider, secret, timestampMs = Date.now()) {
  if (!secret) {
    return null;
  }

  if (provider === "dingtalk") {
    const stringToSign = `${timestampMs}\n${secret}`;
    const sign = crypto
      .createHmac("sha256", secret)
      .update(stringToSign, "utf8")
      .digest("base64");
    return { timestamp: String(timestampMs), sign };
  }

  if (provider === "feishu") {
    const timestampSec = Math.floor(timestampMs / 1000);
    const stringToSign = `${timestampSec}\n${secret}`;
    const sign = crypto
      .createHmac("sha256", stringToSign)
      .update("")
      .digest("base64");
    return { timestamp: String(timestampSec), sign };
  }

  return null;
}

/**
 * Build a provider-specific notification payload from a Trellis task event.
 */
export function buildNotificationPayload(provider, event, task = {}, options = {}) {
  const eventLabel = EVENT_LABELS[event] ?? event;
  const taskName = task.title || task.name || task.slug || "未命名任务";
  const status = task.status || "unknown";
  const branch = task.branch || "-";
  const developer = task.developer || task.assignee || task.owner || "-";
  const issueLine = Array.isArray(task.issueIds) && task.issueIds.length > 0
    ? task.issueIds.join(", ")
    : (task.issueId || "-");

  const markdownLines = [
    `**[GwTrellis] ${eventLabel}**`,
    `- 任务：${taskName}`,
    `- 状态：${status}`,
    `- 分支：${branch}`,
    `- 关联单号：${issueLine}`,
    `- 负责人：${developer}`,
  ];
  const markdownText = markdownLines.join("\n");

  if (provider === "feishu") {
    const payload = {
      msg_type: "interactive",
      card: {
        header: {
          title: {
            tag: "plain_text",
            content: `[GwTrellis] ${eventLabel}: ${taskName}`,
          },
          template: event === "after_archive" ? "green" : "blue",
        },
        elements: [
          {
            tag: "markdown",
            content: markdownLines.slice(1).join("\n"),
          },
        ],
      },
    };
    if (options.secret) {
      const sig = computeWebhookSignature("feishu", options.secret, options.timestampMs);
      if (sig) {
        payload.timestamp = sig.timestamp;
        payload.sign = sig.sign;
      }
    }
    return payload;
  }

  if (provider === "wecom") {
    return {
      msgtype: "markdown",
      markdown: {
        content: markdownText,
      },
    };
  }

  if (provider === "dingtalk") {
    return {
      msgtype: "markdown",
      markdown: {
        title: `[GwTrellis] ${eventLabel}`,
        text: `### [GwTrellis] ${eventLabel}\n\n${markdownLines.slice(1).join("\n")}`,
      },
    };
  }

  throw new Error(`Unsupported notify provider: ${provider}`);
}

/**
 * Dispatch a task lifecycle notification via configured webhook (fail-soft).
 */
export async function sendNotification(config, event, task, runtime = {}) {
  if (!config?.enabled) {
    return { skipped: true, reason: "disabled" };
  }

  const events = Array.isArray(config.events) ? config.events : [];
  if (events.length > 0 && !events.includes(event)) {
    return { skipped: true, reason: "event_filtered" };
  }

  const provider = config.provider || "feishu";
  const env = runtime.env ?? process.env;
  const webhookEnv = config.webhookEnv || "GW_NOTIFY_WEBHOOK";
  const secretEnv = config.secretEnv || "GW_NOTIFY_SECRET";
  const webhookUrl = env[webhookEnv] || "";
  const secret = env[secretEnv] || "";
  const dryRun = Boolean(runtime.dryRun ?? config.dryRun);

  const payload = buildNotificationPayload(provider, event, task, {
    secret,
    timestampMs: runtime.timestampMs,
  });

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      provider,
      webhookConfigured: Boolean(webhookUrl),
      payload,
    };
  }

  if (!webhookUrl) {
    return {
      skipped: true,
      reason: `missing_env:${webhookEnv}`,
      provider,
    };
  }

  let targetUrl = webhookUrl;
  if (provider === "dingtalk" && secret) {
    const sig = computeWebhookSignature("dingtalk", secret, runtime.timestampMs);
    if (sig) {
      const sep = targetUrl.includes("?") ? "&" : "?";
      targetUrl = `${targetUrl}${sep}timestamp=${encodeURIComponent(sig.timestamp)}&sign=${encodeURIComponent(sig.sign)}`;
    }
  }

  const fetchImpl = runtime.fetchImpl ?? globalThis.fetch;
  const response = await fetchImpl(targetUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Notify webhook failed with HTTP ${response.status}`);
  }

  return { ok: true, dryRun: false, provider, status: response.status };
}
