# Vue 3 / TypeScript 前端开发规范

> 面向前端模块的 Trellis Spec 入口。每次改动 Vue 3 / TypeScript 代码前，必须先阅读本页与对应子文档。

## 规范目录

| 文档 | 覆盖内容 | 适用场景 |
| --- | --- | --- |
| [TypeScript 与工程结构规范](./coding-standards.md) | TS 严格类型、目录分层、命名与 ESLint 约定 | 所有前端模块开发 |
| [Vue 3 Composition API 规范](./vue3-composition.md) | `<script setup>`、Props/Emits 类型、Composables 与响应式陷阱 | 编写或重构 `.vue` 组件与 hooks |
| [Pinia 状态与 API 层规范](./state-and-api.md) | Store 拆分、Axios 类型化封装、错误处理与权限控制 | 状态管理与后端接口联调 |
| [组件性能、安全与测试规范](./ui-and-performance.md) | 懒加载、长列表、XSS 防护与 Vitest 单元测试 | 性能优化、富文本与测试 |

---

## Pre-Development Checklist

- [ ] 已明确接口入参/出参 TypeScript 类型定义（与后端契约对齐，禁止先写 `any` 占位）。
- [ ] 已确认组件归属（公共基础组件 `src/components/` vs 业务领域模块 `src/views|features/`），避免重复造轮子。
- [ ] 已梳理页面权限点（路由权限 + 按钮级指令/权限标识）及加载/空态/异常三态。
- [ ] 若包含定时器、事件监听、WebSocket 或第三方图表示例，已规划 `onUnmounted` 销毁逻辑。

## Quality Check

- [ ] 无新增未经说明的 `any`、`@ts-ignore` 或非空断言滥用（`!.`）。
- [ ] `<script setup lang="ts">` 使用类型化 `defineProps<T>()` 与 `defineEmits<T>()`，无 `reactive` 解构丢响应式问题。
- [ ] 所有网络请求经过 `src/api/` 统一封装，具备防重复提交与可读错误提示，不直接裸写 `fetch`/`axios` 散落组件。
- [ ] 无未净化的 `v-html` 或 `dangerouslySetInnerHTML`，URL 跳转已校验安全协议。
- [ ] `typecheck`（`vue-tsc --noEmit`）、`lint` 与关键 Composable/组件单测（Vitest）全部通过。
