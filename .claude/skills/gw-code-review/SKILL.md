---
name: gw-code-review
description: "团队规范驱动代码评审技能。基于 git diff 对照 .trellis/spec/ 前后端规范、通用工作流与任务制品开展审查，要求给出 file:line 证据并核验排除误报。禁止自动执行 git commit/push。"
---

# 团队代码评审流程（GwTrellis）

在提交代码或发起 MR 前，对照团队 Spec 与任务文档对当前改动进行客观、可验证的代码评审。

## 审查步骤

### 1. 收集变更范围与任务上下文
- 运行 `git status` 与 `git diff`（含 `git diff --staged`），明确变更文件清单。
- 读取当前任务目录下的 `prd.md`、`design.md`（如有），以及 `.trellis/templates/gw/review-checklist.zh.md`。
- 按改动文件类型按需读取规范：
  - 通用规范：`.trellis/spec/guides/gw-index.md`、`.trellis/spec/guides/gw-git-convention.md`
  - 后端 Java/Spring：`.trellis/spec/backend/index.md` 及相关子规范
  - 前端 Vue/TS：`.trellis/spec/frontend/index.md` 及相关子规范

### 2. 分维度审查要点
1. **需求一致性**：改动是否覆盖 `prd.md` 所有 AC？是否存在超出范围的无关修改？
2. **正确性与边界**：空指针/空集合、并发竞态、事务回滚边界（`rollbackFor = Exception.class`）、N+1 查询、前端 `reactive` 解构与清理。
3. **架构与可维护性**：是否存在跨层直调、DTO/DO 混用、重复逻辑、无说明的 `any` 或 `@ts-ignore`。
4. **测试充分性**：新增或改动的核心分支/异常路径是否有对应单元测试，是否存在仅测 Mock 的空洞断言。

### 3. 证据核验与防误报规则
- **每一条问题都必须给出 `file:line` 路径与实际代码依据**。
- 报告问题前必须追踪变量与调用链真实来源，**严禁把受信任内部配置或文档明确设计的行为误判为 Bug**。

### 4. 输出格式
按严重级别分三类输出（未发现问题的分类标注“无”）：
- **CRITICAL（阻断合并）**：功能缺陷、数据损坏/事务失效、严重越权或规范红线违背。
- **WARNING（建议修复）**：边界缺失、潜在性能/N+1 隐患、测试覆盖不足。
- **NIT（风格微调）**：命名、注释或可读性改进建议。

## 禁止操作
- 严禁执行 `git commit`、`git push`、`git merge` 或修改用户本地 Git 历史。
