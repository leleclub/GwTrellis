# 团队研发工作流与门禁规范（GwTrellis）

在官方 Trellis 四阶段循环（Plan → Implement → Verify → Finish）基础上，增加中文工程模板、门禁停止点与企业工具链联动。

## 1. 全流程阶段与产出物

| 阶段 | 核心目标 | 标准产出 | 推荐 Skill / Sub-Agent |
| --- | --- | --- | --- |
| 1. 需求澄清（Plan） | 对齐业务边界、异常路径、关联需求单号 | `<task>/prd.md` | `gw-prd-zh` / `trellis-brainstorm` |
| 2. 技术设计（Design） | 评估影响模块、接口契约、DDL 兼容性与风险 | `<task>/design.md`、`implement.jsonl`、`check.jsonl` | `trellis-before-dev` |
| 3. 分层实现（Implement） | 严格遵循前后端 Spec 编写业务代码与单元测试 | 代码变更 + 单元测试 | `trellis-implement` + `gw-unit-test` |
| 4. 交叉验证（Verify） | Diff 评审、单测/构建验证、安全审计与门禁检查 | 评审报告、全量校验通过 | `gw-code-review` (`gw-reviewer`)、`gw-security-audit` (`gw-security`)、`gw-tester` |
| 5. 收尾归档（Finish） | 更新 Spec 经验、记录 Session Journal、发起 MR | 归档任务、创建 MR | `trellis-finish-work`、`gw-trellis mr` |

## 2. 强制停止与人工确认门禁（Stop-and-Ask Gates）

AI 在遇到以下场景时 **禁止自行假设继续编码**，必须暂停并向开发者确认：

1. **需求歧义或关键验收标准缺失**：业务状态机、权限边界、计费/资金口径不明确。
2. **破坏性数据库变更**：删除字段/表、修改字段类型、大表在线加索引或不可逆数据清洗。
3. **对外接口契约不兼容改动**：修改已有接口 URI、请求/响应字段类型或错误码语义。
4. **认证鉴权与安全边界调整**：放开白名单路由、调整 RBAC 校验逻辑、引入新第三方依赖。
5. **连续两次验证失败**：单测、编译或环境检查两次修复未果时，停止盲目尝试并汇报根因。

## 3. 中文文档与上下文清单约定

- 所有新建任务的 `prd.md` 优先基于 `.trellis/templates/gw/prd-template.zh.md` 编写，并在元信息保留需求单号（如 `ZT-1024`、`JIRA-205`），方便生命周期钩子自动识别同步。
- 为子代理编排上下文清单（`implement.jsonl` / `check.jsonl`）时，至少纳入：
  - `.trellis/spec/guides/gw-security-baseline.md`
  - 对应改动层的 `.trellis/spec/backend/*.md` 或 `.trellis/spec/frontend/*.md`
  - 当前任务的 `prd.md` 与 `design.md`

## 4. 禁止事项（Red Lines）

- 实现类与评审类子代理 **禁止自动执行 `git commit`、`git push`、`git merge`**。
- 禁止为绕过单测或检查而删除断言、注释测试或关闭 Lint 规则而不做说明。
- 禁止将真实 Token、密码、内网 IP/地址硬编码进源码或 `.trellis/` 资产。
