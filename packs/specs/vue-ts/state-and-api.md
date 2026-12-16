# Pinia 状态管理与 API 请求层规范

## 1. Pinia Store 设计原则

- 优先使用 **Setup Store** 语法（`defineStore('auth', () => { ... })`），获得更自然的 TypeScript 类型推导与 `computed` / `watch` 组合能力。
- **最小化全局状态**：仅将跨页面长期共享的数据（当前登录用户信息、权限菜单、全局字典缓存）放入 Pinia；页面临时筛选条件、弹窗显隐、单页列表数据留在页面局部状态或 Composable 中。
- 修改共享状态收敛在 Store 的 Action 内完成，方便追踪状态流转与调试。

## 2. 统一 API 层封装

- **禁止在 `.vue` 组件中直接导入 `axios` 硬写 URL**：所有接口按业务域定义在 `api.ts` 中，显式声明请求入参类型与返回类型：

```ts
export function fetchOrderDetail(orderId: string): Promise<OrderDetailVO> {
  return http.get<OrderDetailVO>(`/api/v1/orders/${encodeURIComponent(orderId)}`);
}
```

- **请求/响应拦截器职责**：
  1. 请求拦截：统一注入认证 Header（如 Bearer Token）及链路追踪 `X-Trace-Id`（如需要）。
  2. 响应拦截：统一解包后端 `Result<T>`（校验 `code === '0'`），非零错误码自动弹出可读中文错误提示并 reject 带业务错误码的 `ApiError` 对象；HTTP `401` 统一跳转登录或触发无感刷新（需互斥锁防并发多次刷新）。
- **并发与竞态控制**：搜索联想、Tab 快速切换等频繁请求必须传递 `AbortSignal` 取消上一次未完成请求；提交按钮必须绑定 `submitting` 状态锁防止重复点击提交。

## 3. 路由与前端权限控制

- 路由统一配置 `meta: { title, requiresAuth, permissions }`，在全局 `router.beforeEach` 守卫中拦截未登录或无权限访问。
- 按钮级权限通过统一指令或 `usePermission().hasPermission('order:export')` 控制；前端隐藏仅用于 UX 体验，必须配合后端接口鉴权。
