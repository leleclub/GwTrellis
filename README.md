# GwTrellis

基于 [`mindfold-ai/Trellis`](https://github.com/mindfold-ai/Trellis) 打造的团队定制版 AI 研发规范与工作流叠加层。

`GwTrellis` 不 Fork 上游 AGPL-3.0 源码，而是采用 **零依赖 Node.js ESM CLI 包装 + 团队资产叠加层（Overlay）** 模式：
- **零冲突升级**：官方 `@mindfoldhq/trellis` 通过 `.trellis/.template-hashes.json` 管理基础框架；`GwTrellis` 通过 `.trellis/.gw-manifest.json` 独立跟踪团队资产，互不覆盖。
- **全平台兼容（22 个 AI 编程工具）**：透传调用官方 `trellis init` / `trellis update`，并自动把团队 Skills 与 Sub-Agents 分发至 `.agents/skills/`、`.trellis/agents/` 以及目标仓库启用的平台目录（如 Claude Code、Cursor、Codex TOML、OpenCode、Gemini CLI、GitHub Copilot、Trae、Kimi 等）。
- **开箱即用技术栈规范**：内置团队通用规范（工作流门禁、Git 约定、安全基线）以及 **Java / Spring Boot**、**Vue 3 / TypeScript** 规范包。
- **中文流程模板与专属角色**：内置中文 PRD、技术设计、MR 评审门禁模板，以及 `gw-prd-zh`、`gw-code-review`、`gw-unit-test`、`gw-security-audit` 技能和对应子代理。
- **企业工具链 Hooks**：挂接上游 `.trellis/config.yaml` 原生任务生命周期钩子，开箱预留 **飞书 / 企业微信 / 钉钉** 通知、**禅道 / Jira / 自定义** 需求单同步及 **GitLab / Gitea** MR 工具链。

---

## 环境要求

- **Node.js >= 18**（`gw-trellis` 与所有 Hook 脚本均采用零第三方依赖的原生 ESM，无需构建或安装运行期依赖）
- **Git**
- **Python >= 3.9**（运行官方 `@mindfoldhq/trellis` 内部脚本 `.trellis/scripts/*.py` 所需）
- **官方 Trellis CLI**（可选全局安装：`npm i -g @mindfoldhq/trellis`；未全局安装时 `gw-trellis` 会自动通过 `npx --yes @mindfoldhq/trellis` 调用）

---

## 快速开始

### 1. 安装 `gw-trellis`

```bash
# 从 GitHub 仓库全局安装
npm install -g git+https://github.com/leleclub/GwTrellis.git

# 或本地克隆开发联调
git clone https://github.com/leleclub/GwTrellis.git
cd GwTrellis
npm link
```

### 2. 在业务仓库初始化

```bash
# 在业务项目根目录执行（会先调用官方 trellis init，再注入团队叠加层）
gw-trellis init --stack java-spring,vue-ts --platforms claude-code,cursor,codex -u your-name

# 如需离线或跳过官方 trellis init（仅写入团队叠加层）
gw-trellis init --skip-upstream --stack java-spring,vue-ts --platforms claude-code,cursor
```

### 3. 日常更新与巡检

```bash
# 查看所有内置资产包
gw-trellis packs list

# 仅同步团队最新规范与 Skills（保留本地已修改文件，不覆盖冲突）
gw-trellis sync

# 如确认要用团队最新版覆盖本地修改，追加 --force
gw-trellis sync --force

# 同时升级官方 Trellis 与团队叠加层
gw-trellis update

# 巡检环境、清单完整性、Hook 注册与集成环境变量
gw-trellis doctor
gw-trellis doctor --strict

# 校验分支规范并预览/创建 GitLab 或 Gitea MR
gw-trellis mr --dry-run
```

---

## 内置资产包清单

| 类别 | ID | 同步目标目录 | 说明 |
| --- | --- | --- | --- |
| 通用规范 | `common` | `.trellis/spec/guides/` | `gw-index.md`、`gw-workflow.md`、`gw-git-convention.md`、`gw-security-baseline.md` |
| 后端规范 | `java-spring` | `.trellis/spec/backend/` | Java 分层、REST API、MyBatis/JPA 事务、JUnit5 + Mockito 与安全 |
| 前端规范 | `vue-ts` | `.trellis/spec/frontend/` | TS 严格类型、Composition API、Pinia 与 API 层、性能与 XSS 防护 |
| 中文模板 | `zh-standard` | `.trellis/templates/gw/` | 中文 PRD、技术方案设计、MR 合并前门禁检查清单 |
| 团队 Skills | `gw-prd-zh` / `gw-code-review` / `gw-unit-test` / `gw-security-audit` | `.agents/skills/` + 各启用平台 | 中文 PRD 梳理、Diff 评审、单测补齐、安全审计 |
| 子代理 | `gw-reviewer` / `gw-tester` / `gw-security` | `.trellis/agents/` + 各启用平台 | 自动适配 Markdown / `.agent.md` / Codex `.toml` |
| 企业 Hooks | `enterprise-hooks` | `.trellis/scripts/gw/` | 飞书/企微/钉钉通知、禅道/Jira 同步、GitLab/Gitea MR |

---

## 仓库目录结构

```text
GwTrellis/
├── packages/
│   └── cli/
│       ├── bin/gw-trellis.mjs       # CLI 可执行入口
│       ├── src/                     # 核心同步、平台分发、YAML Hook 合并、命令实现
│       └── test/                    # 基于 node:test 的自动化测试
├── packs/
│   ├── registry.json                # 资产包目录清单
│   ├── specs/                       # 通用规范、Java/Spring、Vue/TS 规范包
│   ├── workflow/                    # 中文 PRD / Design / Review 模板
│   ├── skills/                      # 团队定制 Skills
│   ├── agents/                      # 团队定制 Sub-Agents
│   └── hooks/                       # 生命周期入口与飞书/企微/钉钉/禅道/Jira/GitLab/Gitea 适配器
├── docs/
│   ├── ARCHITECTURE.md              # 架构边界与运行机制说明
│   ├── CUSTOMIZATION.md             # 扩展技术栈、Skills 与内部集成指南
│   └── INTRANET_SETUP.md            # 内网 npm 私有源发布与环境变量配置指南
├── .npmrc.example
├── LICENSE                          # MIT
└── package.json
```

---

## 文档导航

- [架构设计说明](./docs/ARCHITECTURE.md)
- [团队二次定制指南](./docs/CUSTOMIZATION.md)
- [内网部署与 CI 接入指南](./docs/INTRANET_SETUP.md)
