# 组件性能、安全与测试规范

## 1. 渲染性能与工程优化

- **路由与重型组件懒加载**：所有路由页面使用 `() => import('./views/OrderListView.vue')` 动态导入；富文本编辑器、代码编辑器、复杂图表等大体积组件使用 `defineAsyncComponent` 按需加载。
- **列表渲染约束**：`v-for` 必须提供稳定且唯一的业务 `:key`（严禁使用数组下标 `index` 作为可编辑/可排序列表的 `key`）；超过 200 条的渲染列表使用分页或虚拟滚动（Virtual Scroller）。
- **高频交互节流/防抖**：搜索输入框、窗口 `resize`、滚动监听必须使用 `debounce` / `throttle`（建议 200~300ms）。

## 2. 前端安全红线（XSS / CSRF / 敏感信息）

- **严禁未经净化的 `v-html`**：默认一律使用插值 `{{ text }}` 自动转义；确需渲染 HTML 富文本时，必须先经过 `DOMPurify.sanitize(html)` 处理，并在代码评审中重点说明。
- **安全跳转**：禁止直接将接口或 Query 参数传入 `window.open(url)` 或 `<a :href="url">` 而不校验协议（防止 `javascript:` 伪协议 XSS），必须限制仅允许 `http://`、`https://` 或站内相对路径 `/`。
- **禁止前端硬编码密钥**：任何第三方服务 Secret、管理员密码、签名私钥不得放进前端源码或 `VITE_*` 公开环境变量。

## 3. 单元测试规范（Vitest + Vue Test Utils）

- **测试重点**：
  1. 复杂工具函数、表单校验器、状态转换与纯逻辑函数（100% 核心分支覆盖）。
  2. 核心 Composables（Mock API 响应，验证 loading、错误回滚、边界页码、AbortController 取消行为）。
  3. 公共业务组件（验证 Props 渲染、交互触发 Emits、禁用态/加载态行为，不测试第三方组件库内部 DOM 实现细节）。
- 每次测试后注意清理 Mock（`vi.restoreAllMocks()`）与挂载组件（`wrapper.unmount()`），保证用例独立可重复运行。
