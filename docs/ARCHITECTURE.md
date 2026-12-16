# GwTrellis 架构设计

## 1. 分层边界（为什么采用叠加层模式）

`mindfold-ai/Trellis` 采用 **AGPL-3.0** 协议，核心由平台模板生成器（22 个 AI 编程工具）和 `.trellis/scripts/*.py` 任务/上下文引擎组成。`GwTrellis` 采取「不修改上游源码、通过外层 CLI + 约定目录叠加」的架构：

```text
+-------------------------------------------------------------------+
|  项目本地定制层（Project-local Overrides）                         |
|  - .trellis/gw-config.json（项目选用的技术栈、集成开关与正则）      |
|  - 项目开发人员对 Spec 的手工补充（受 .gw-manifest.json 冲突保护）   |
+-------------------------------------------------------------------+
                                  ▲
                                  │ 非破坏性叠加 & 冲突检测
+-------------------------------------------------------------------+
|  GwTrellis 团队叠加层（MIT，tracked by .trellis/.gw-manifest.json） |
|  - .trellis/spec/{guides/gw-*, backend/*, frontend/*}             |
|  - .trellis/templates/gw/*（中文 PRD / Design / Review 模板）      |
|  - .agents/skills/gw-* + 各启用平台 skills/agents 镜像             |
|  - .trellis/scripts/gw/*（飞书/企微/钉钉/禅道/Jira/GitLab 钩子）   |
|  - .trellis/config.yaml hooks 块 & workflow.md 补充段落            |
+-------------------------------------------------------------------+
                                  ▲
                                  │ 透传执行 trellis init / update
+-------------------------------------------------------------------+
|  官方 @mindfoldhq/trellis 上游层（tracked by .template-hashes.json）|
|  - .trellis/workflow.md, .trellis/scripts/*.py, 平台 hooks/commands |
+-------------------------------------------------------------------+
```

### 升级零冲突机制
1. **Hash 清单隔离**：上游仅清理或比对 `.trellis/.template-hashes.json` 中记录的文件；`GwTrellis` 仅跟踪 `.trellis/.gw-manifest.json` 中的托管文件。
2. **本地修改保护**：`applyManagedFiles` 在更新文件前会比对「磁盘现状 SHA-256」与「上次同步记录 SHA-256」：
   - 若一致：安全静默更新为最新版本；
   - 若不一致：认定开发者在业务仓库做了定制修改，跳过覆盖并列入 `skippedConflicts`，提示用户决定是否使用 `--force`。
3. **YAML 与 Markdown 幂等注入**：
   - `.trellis/config.yaml` 通过 `# GW-TRELLIS:HOOKS:BEGIN/END` 或非破坏性解析向既有 `hooks:` 键补充 4 个事件命令，保留项目原有钩子。
   - `.trellis/workflow.md` 通过 `<!-- GW-TRELLIS:BEGIN/END -->` 区块增量更新，不影响上游主干段落升级。

---

## 2. 22 平台自动适配与分发

`packages/cli/src/constants.mjs` 完整对齐上游 `AI_TOOLS` 的 22 个平台配置：

- **通用根目录保底**：无论检测出哪些平台，都会写入 `.agents/skills/gw-*/SKILL.md` 与 `.trellis/agents/gw-*.md`。
- **自动检测机制**（`detectConfiguredPlatforms`）：
  1. 优先读取 `--platforms` 参数或 `.trellis/gw-config.json` 中的 `platforms` 显式列表；
  2. 为空时，自动扫描上游 `.trellis/.template-hashes.json` 的键前缀以及磁盘上已有的平台目录（`.claude/`、`.cursor/`、`.codex/`、`.opencode/`、`.gemini/`、`.github/skills` 等）。
- **差异化格式转换**：
  - Markdown 类平台（Claude Code、Cursor、Qoder、Trae、CodeBuddy、Kimi、Snow 等）：同步到各自 `skillsDir` 与 `agentsDir`；
  - GitHub Copilot：Agent 输出为 `.github/agents/gw-*.agent.md`；
  - Factory Droid：Agent 输出为 `.factory/droids/gw-*.md`；
  - OpenAI Codex：Skills 复用 `.agents/skills/`，Agent 自动将 YAML frontmatter + Markdown 正文转为 `.codex/agents/gw-*.toml`（含 `name`、`description` 与三引号 `developer_instructions`）。

---

## 3. 企业工具链 Hook 执行流

当上游 Trellis 执行 `task.py create/start/finish/archive` 时，通过 `.trellis/config.yaml` 触发：

```text
trellis task.py <event>
   └─► 设置 TASK_JSON_PATH 环境变量
        └─► 执行 node ./.trellis/scripts/gw/on-task-event.mjs <event>
             ├─► 读取 .trellis/gw-config.json
             ├─► 读取 task.json + 同目录 prd.md（提取需求单号如 ZT-1024）
             ├─► [after_start] 可选分支命名校验 (gitPlatform.branchPattern)
             ├─► [notify] 飞书 / 企业微信 / 钉钉 Webhook 通知
             └─► [issueTracker] 禅道 / Jira / 自定义平台状态同步
```

**Fail-Soft 设计原则**：`on-task-event.mjs` 对所有外部 HTTP 调用与配置解析异常进行捕获，仅向 `stderr` 输出清晰告警并始终返回退出码 `0`，确保内网波动或未配置环境变量时绝不阻塞开发者的正常研发流。
