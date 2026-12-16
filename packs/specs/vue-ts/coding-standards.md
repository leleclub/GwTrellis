# TypeScript 与前端工程结构规范

## 1. TypeScript 严格类型要求

- 开启 `strict: true` 与 `noUncheckedIndexedAccess`（推荐）；**严禁新增未说明原因的 `any`**，未知结构请使用 `unknown` + 类型守卫或 `zod` 校验收敛。
- 禁止使用 `@ts-ignore` 掩盖编译错误；确属第三方声明缺失时，优先补充 `.d.ts` 声明，退一步才可使用带原因注释的 `@ts-expect-error`。
- API 模型使用 `interface`（便于声明合并与语义清晰），联合类型/交叉类型/工具类型使用 `type`；优先使用字符串字面量联合类型（如 `type OrderStatus = 'pending' | 'paid' | 'cancelled'`）替代运行期冗余 `enum`。
- 对可为空的接口字段显式标注 `T | null` 或 `T | undefined`，在 UI 渲染边界提供安全兜底值（`??`）。

## 2. 按业务域组织目录结构

推荐按特征域（Feature-oriented）组织代码，避免把所有业务全堆入巨型全局目录：

```text
src/
├── api/                 # 统一 HTTP 客户端实例、拦截器与基础类型
├── components/          # 跨业务复用的通用 UI 组件（不耦合具体业务 API）
├── composables/         # 全局通用组合式函数（usePagination, useDebounce 等）
├── features/            # 业务域模块（如 order/, user/）
│   └── order/
│       ├── api.ts       # 订单接口与 DTO/VO 类型
│       ├── components/  # 订单域子组件
│       ├── composables/ # useOrderDetail.ts 等业务 hook
│       ├── store.ts     # 领域 Pinia store（如需要）
│       └── views/       # 路由页面组件
├── router/              # 路由表与导航守卫
└── stores/              # 全局级状态（仅 auth/app/permission 等跨页共享状态）
```

## 3. 命名与代码风格

- **文件命名**：组件使用 `PascalCase.vue`（如 `OrderFilterBar.vue`）；Composables 使用 `useXxx.ts`；工具模块使用 `kebab-case.ts` 或一致的 `camelCase.ts`。
- **变量与常量**：布尔值命名带 `is` / `has` / `can` / `should` 前缀；常量使用 `UPPER_SNAKE_CASE`；事件处理函数命名以 `handle` 开头（`handleSubmit`），向父组件抛出的事件回调使用 `onXxx`。
- **导入顺序**：按「Vue/外部库 → 内部 `@/` 别名模块 → 相对路径模块 → 类型导入（`import type`）」分组，启用 ESLint + Prettier 自动格式化，避免手调格式污染 Git Diff。
