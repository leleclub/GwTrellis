# 合并请求（MR）前评审与发布门禁清单

> 提交 MR 前请逐项核验；AI 审查（`gw-code-review` / `gw-security-audit`）与人工评审共用此标准。

## 1. 需求与设计一致性
- [ ] 变更范围与 `prd.md`、`design.md` 一致，无遗漏验收标准，无顺手夹带的无关改动。
- [ ] 分支名称符合规范（`feat|fix|hotfix|refactor|chore|docs/<issue-id>-<slug>`），提交记录清晰。

## 2. 后端规范核验（如涉及 Java / Spring Boot）
- [ ] 严格分层：`Controller -> Service -> Manager -> Mapper`，无 DO 直接暴露给接口。
- [ ] 外部入参均有 `@Valid`/`@Validated` 及合理上限校验（如 `pageSize` 上限）。
- [ ] `@Transactional(rollbackFor = Exception.class)` 无同类自调用、无事务内 RPC/IO。
- [ ] 无循环查库（N+1）、无 `SELECT *`、MyBatis 参数无不安全 `${}` 拼接。

## 3. 前端规范核验（如涉及 Vue 3 / TypeScript）
- [ ] 无新增未解释的 `any` / `@ts-ignore`，`vue-tsc --noEmit` 类型检查通过。
- [ ] `<script setup lang="ts">` 无 `reactive` 解构丢响应式问题；定时器/监听器已在 `onUnmounted` 清理。
- [ ] 请求统一经由 `api/` 层并有防重复提交锁；无未净化 `v-html`。

## 4. 安全与合规核验
- [ ] 代码与配置中无硬编码密钥、Token、密码或内网真实凭据。
- [ ] 服务端所有资源读写均校验当前登录主体权限（防水平越权 IDOR）。
- [ ] 日志中已对手机号、证件号、Token 等敏感字段脱敏，未向前端泄露堆栈/SQL。

## 5. 测试与经验沉淀
- [ ] 单元测试与 Lint/Build 全量通过（无跳过或空洞断言）。
- [ ] 本次开发中踩坑或新增通用约定已回写至 `.trellis/spec/`，并准备执行 `/trellis:finish-work`（或等价收尾流程）。
