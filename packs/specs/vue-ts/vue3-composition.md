# Vue 3 Composition API 规范

## 1. `<script setup lang="ts">` 标准写法

所有新组件统一使用 `<script setup lang="ts">`，并保持块序一致：`defineOptions`（如需） → `defineProps` / `defineEmits` → 响应式状态 → `computed` → `watch` → 生命周期钩子 → 事件处理方法。

```vue
<script setup lang="ts">
interface Props {
  orderId: string;
  readonly?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  readonly: false,
});

const emit = defineEmits<{
  (e: "submitted", orderId: string): void;
  (e: "cancel"): void;
}>();
</script>
```

## 2. 响应式编程常见陷阱

- **禁止直接解构 `reactive` 或 `props`**：直接 `const { count } = state` 会丢失响应式连接；需使用 `toRefs(state)` 或保持 `props.xxx` 访问，或优先使用 `ref<T>()` 声明局部状态。
- **避免 `watch` 滥用**：凡是可以通过现有状态直接派生的值，一律用 `computed` 而非 `watch` 手动同步两个 `ref`（防止循环触发与时序 Bug）。
- **警惕深度监听**：避免对大列表或深层对象无脑开启 `{ deep: true }`；精确监听具体字段 `() => props.orderId`。
- **防内存泄漏**：在组件内注册的 `setInterval`、`setTimeout`、`window.addEventListener`、`ResizeObserver`、ECharts 实例必须在 `onUnmounted`（或 `onScopeDispose`）中清理销毁。

## 3. Composables 抽取原则

- 单个 `.vue` 文件超过 250~300 行时，应将表单状态流转、表格分页查询、轮询逻辑抽离为独立的 `useXxx.ts` Composable。
- Composable 应返回只读状态（或明确可控的 `ref`）与语义化操作方法（`{ loading, rows, total, refresh, reset }`），且遵循单一职责，不直接操作无关 DOM 节点。
- 禁止在异步 `await` 之后注册生命周期钩子（`onMounted` / `onUnmounted`）或使用 `inject()`。
