# 团队二次定制指南

本文说明如何在 `GwTrellis` 仓库中扩展新的技术栈规范包、自定义 Skills / Sub-Agents 以及对接企业内部系统适配器。

---

## 1. 新增技术栈 Spec 包（例如 Go / Python）

1. **新建目录与入口文件**：在 `packs/specs/` 下新建目录，例如 `packs/specs/go-gin/`，至少包含 `index.md`（必须含 `Pre-Development Checklist` 与 `Quality Check` 两节，以便官方 Trellis 流程自动识别）以及若干子规范 `.md`。
2. **注册到 `packs/registry.json`**：
   ```json
   {
     "id": "go-gin",
     "category": "specs",
     "title": "Go / Gin 后端规范包",
     "description": "项目分层、错误处理、并发与上下文取消、单测约定",
     "sourceDir": "specs/go-gin",
     "targetDir": ".trellis/spec/backend-go",
     "defaultEnabled": false
   }
   ```
   > 建议不同语言落入互不冲突的 `targetDir`（如 `.trellis/spec/backend`、`.trellis/spec/backend-go`、`.trellis/spec/frontend`）。
3. **验证与同步**：
   ```bash
   node ./packages/cli/bin/gw-trellis.mjs packs list
   gw-trellis init --target /path/to/repo --stack go-gin --skip-upstream
   ```

---

## 2. 新增自定义 Skill 或 Sub-Agent

### 新增 Skill
1. 在 `packs/skills/` 下创建目录，例如 `packs/skills/gw-sql-review/SKILL.md`：
   ```markdown
   ---
   name: gw-sql-review
   description: "DDL 与 SQL 索引性能评审技能..."
   ---
   # SQL 与索引评审流程
   ...
   ```
2. 在 `packs/registry.json` 中新增一条 `"category": "skills"` 记录。
3. 同步时，`gw-trellis` 会自动写入 `.agents/skills/gw-sql-review/SKILL.md`，并同步镜像到已检测到的平台目录（`.claude/skills/`、`.cursor/skills/` 等）。

### 新增 Sub-Agent
1. 在 `packs/agents/` 下创建 Markdown 文件，例如 `packs/agents/gw-dba.md`（带 `name`、`description`、`tools`、`labels` frontmatter，并在底部声明 `Forbidden Operations`）。
2. 在 `packs/registry.json` 中新增一条 `"category": "agents"` 记录。
3. 同步时会自动为 Codex 生成 `.codex/agents/gw-dba.toml`，为 Copilot 生成 `.github/agents/gw-dba.agent.md`，为 Claude/Cursor/Trae 等生成 `.md`。

---

## 3. 扩展内部工具链适配器

所有钩子适配器位于 `packs/hooks/adapters/`，保持 **零外部依赖（Node.js >= 18 原生 `fetch` 与 `node:crypto`）** 与 **支持 `dryRun: true`**：

1. 在 `packs/hooks/adapters/` 新增模块（或扩展 `issue-tracker.mjs` / `notify.mjs` 的 `provider` 分支）。
2. 所有密钥、Webhook、Token 均通过 `gw-config.json` 中的 `*Env` 字段名间接引用环境变量，禁止硬编码真实凭据。
3. 在 `packs/hooks/on-task-event.mjs` 中以独立 `try/catch` 调用适配器，保持 fail-soft（不抛出未捕获异常）。
4. 在 `packages/cli/test/hooks.test.mjs` 补充对应单测并运行 `npm test` 验证。
