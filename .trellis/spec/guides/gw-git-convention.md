# Git 分支与提交规范

## 1. 分支命名规范

所有开发任务必须从主干保护分支（`main` / `master` / `develop`）拉取特性分支，统一格式：

```text
<type>/<issue-id>-<short-slug>
```

允许的 `<type>`：
- `feat/`：新功能开发（如 `feat/ZT-1024-order-export`）
- `fix/`：常规缺陷修复（如 `fix/PROJ-88-null-pointer`）
- `hotfix/`：生产紧急修复（如 `hotfix/INC-15-payment-timeout`）
- `refactor/`：无功能变化的结构重构（如 `refactor/auth-token-parser`）
- `chore/`：构建、依赖、文档或工程脚手架调整（如 `chore/upgrade-spring-boot`）
- `docs/`：纯文档更新

字符约束：仅使用小写字母、数字、点（`.`）、下划线（`_`）与连字符（`-`）；正则参考：
`^(feat|fix|hotfix|refactor|chore|docs)/[A-Za-z0-9._-]+$`（若启用严格小写前缀则按项目 `gw-config.json` 中 `branchPattern` 校验）。

## 2. 提交信息规范（Conventional Commits + 中文说明）

```text
<type>(<scope>): <简明中文摘要> (#<issue-id>)
```

示例：
- `feat(order): 支持订单按时间范围异步导出 (#ZT-1024)`
- `fix(auth): 修复刷新令牌并发时的竞态失效问题 (#PROJ-88)`
- `test(user): 补充用户分页查询边界单元测试`
- `refactor(api): 抽取 Axios 错误码统一拦截器`

要求：
1. 单次提交聚焦单一目的，避免混合无关格式化改动。
2. 标题不超过 72 字符，正文说明变更原因（Why）而非重复代码细节（What）。
3. 涉及破坏性变更时在正文底部标注 `BREAKING CHANGE: <说明>`。

## 3. Merge Request（MR）门禁规范

发起 MR 前必须确认：
1. 已对照 `.trellis/templates/gw/review-checklist.zh.md` 完成自检。
2. 本地测试、Lint、类型检查全部通过，MR 描述中附上关联需求单号与验证方式。
3. 至少经过 1 次独立 AI 交叉审查（`gw-code-review`）或人工 Peer Review。
4. 严禁对 `main`、`master`、`release/*` 执行 `git push --force`。
