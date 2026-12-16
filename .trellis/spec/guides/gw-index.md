# 团队通用工程指南索引（GwTrellis）

> 本索引补充于 `.trellis/spec/guides/`，作为团队级通用规范入口，由 `gw-trellis` 托管维护。

## 规范清单

| 文档 | 说明 | 适用时机 |
| --- | --- | --- |
| [团队研发工作流与门禁](./gw-workflow.md) | 需求澄清、技术方案、编码实现、交叉检查与归档流程 | 任务启动与跨阶段切换时 |
| [Git 分支与提交规范](./gw-git-convention.md) | 分支命名、Conventional Commits 中文说明、MR 检查项 | 创建分支、提交代码、发起 MR 前 |
| [团队安全基线规范](./gw-security-baseline.md) | 密钥管控、注入防护、越权校验、XSS 与日志脱敏 | 所有接口、持久化、前端渲染改造 |

---

## Pre-Development Checklist

开始编写代码前，请逐项确认：

- [ ] 已确认当前任务目录（`.trellis/tasks/<task>/`）及关联需求单号（如 `ZT-1024` / `PROJ-88` / `#42`）。
- [ ] 已使用 `.trellis/templates/gw/prd-template.zh.md` 明确功能范围、非范围与验收标准。
- [ ] 涉及跨模块、数据库 DDL 或对外接口变更时，已补充 `design.md` 并确认兼容性。
- [ ] 已从对应技术栈目录（`.trellis/spec/backend/index.md`、`.trellis/spec/frontend/index.md`）读取开发前规范。
- [ ] 已校验当前 Git 分支命名符合 `gw-git-convention.md`（禁止直接在 `main` / `master` 开发）。

## Quality Check

提交代码或发起 MR 前，请逐项核验：

- [ ] 改动已覆盖需求所有验收条件，且无超出需求范围的无关重构。
- [ ] 已按技术栈运行单元测试、Lint 与类型检查，无跳过或临时屏蔽用例。
- [ ] 已对照 [团队安全基线规范](./gw-security-baseline.md) 自查密钥、越权、注入与日志脱敏。
- [ ] 变更中发现的新约定或踩坑已沉淀回 `.trellis/spec/`，且准备就绪 `.trellis/templates/gw/review-checklist.zh.md`。
