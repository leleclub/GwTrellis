---
name: gw-prd-zh
description: "团队中文 PRD 梳理与任务初始化技能。按 .trellis/templates/gw/prd-template.zh.md 引导逐题澄清需求、提取禅道/Jira 需求单号并生成结构化 prd.md；需制定开发前中文需求文档时使用。"
---

# 中文 PRD 梳理流程（GwTrellis）

使用 `.trellis/templates/gw/prd-template.zh.md` 作为标准骨架，将口头需求或简短任务描述收敛为可执行、可验收的中文 PRD。

## 执行步骤

### 1. 检查当前任务上下文
- 确认当前任务目录（如 `.trellis/tasks/<task-dir>/`）及已有 `task.json`、`prd.md`。
- 若尚未创建任务目录，提示或按项目工作流通过 Trellis 创建任务后再写入 `prd.md`。

### 2. 提取关键元信息
- 从用户输入中识别 **需求单号**（如 `ZT-1024`、`PROJ-88`、`#42`）与 **目标模块**（Java 后端 / Vue 前端 / DB）。
- 若未提供需求单号或核心边界不清，**一次提出 1~3 个高信息密度问题**，重点确认：
  1. 目标用户与权限校验边界（是否涉及租户/个人数据归属校验？）
  2. 核心异常流与边界条件（空值、并发重复提交、存量数据兼容）
  3. 本期明确 **不做** 的范围（防止范围蔓延）

### 3. 生成结构化 `prd.md`
- 严格参照 `.trellis/templates/gw/prd-template.zh.md` 填充内容，保留需求单号以便生命周期钩子自动提取。
- 验收标准（AC）必须可测试、可验证，避免“体验良好”“性能不错”等模糊表述。
- 如涉及接口或表结构改动，列出接口路径/表变化摘要，并提醒进入技术方案设计（`design.md`）与 `implement.jsonl` 上下文编排。

### 4. 门禁提醒
- 对照 `.trellis/spec/guides/gw-workflow.md` 检查是否触发停止确认门禁（如破坏性 DDL、不兼容契约改动、鉴权规则调整）。
- 输出完成后等待开发者确认 PRD，再进入编码实现阶段。
