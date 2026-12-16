const BEGIN_MARKER = "<!-- GW-TRELLIS:BEGIN -->";
const END_MARKER = "<!-- GW-TRELLIS:END -->";

function buildWorkflowAddendum() {
  return `${BEGIN_MARKER}
## 团队定制规范与工作流补充（GwTrellis）

本项目已启用 **GwTrellis** 团队规范叠加层，请在每次任务执行过程中遵守以下补充约定：

1. **团队通用指南**：开发前先阅读 \`.trellis/spec/guides/gw-index.md\`、\`.trellis/spec/guides/gw-workflow.md\`、\`.trellis/spec/guides/gw-git-convention.md\` 与 \`.trellis/spec/guides/gw-security-baseline.md\`。
2. **中文文档模板**：编写 PRD / 技术方案 / MR 自检清单时，优先复用 \`.trellis/templates/gw/\`（\`prd-template.zh.md\`、\`design-template.zh.md\`、\`review-checklist.zh.md\`）。
3. **团队专属技能与子代理**：
   - \`gw-prd-zh\`：需求澄清与中文 PRD 生成（自动提取禅道/Jira 需求单号）
   - \`gw-code-review\`（对应子代理 \`gw-reviewer\`）：基于 diff 的团队规范代码审查
   - \`gw-unit-test\`（对应子代理 \`gw-tester\`）：Java / Vue 单元测试补齐与验证
   - \`gw-security-audit\`（对应子代理 \`gw-security\`）：安全基线核查
4. **生命周期联调**：任务事件钩子脚本位于 \`.trellis/scripts/gw/on-task-event.mjs\`，集成配置位于 \`.trellis/gw-config.json\`。
${END_MARKER}`;
}

/**
 * Idempotently inject or update the GwTrellis addendum inside `.trellis/workflow.md`.
 */
export function injectWorkflowAddendum(existingContent = "") {
  const normalized = String(existingContent ?? "").replace(/\r\n/g, "\n");
  const addendum = buildWorkflowAddendum();

  const blockRegex = new RegExp(
    `${escapeRegex(BEGIN_MARKER)}[\\s\\S]*?${escapeRegex(END_MARKER)}`,
    "m",
  );

  if (blockRegex.test(normalized)) {
    const next = normalized.replace(blockRegex, addendum);
    return next.endsWith("\n") ? next : `${next}\n`;
  }

  const trimmed = normalized.replace(/\n+$/, "");
  if (!trimmed) {
    return `${addendum}\n`;
  }
  return `${trimmed}\n\n${addendum}\n`;
}

/**
 * Check whether `.trellis/workflow.md` contains the GwTrellis addendum block.
 */
export function hasWorkflowAddendum(content = "") {
  return content.includes(BEGIN_MARKER) && content.includes(END_MARKER);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
