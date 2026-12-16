# REST API 设计规范

## 1. 路由与 HTTP 方法约定

- URI 全部小写，多单词使用中划线（`kebab-case`），以资源名词复数表示集合：
  - `GET /api/v1/orders`：分页查询列表
  - `GET /api/v1/orders/{orderId}`：获取详情
  - `POST /api/v1/orders`：创建资源
  - `PUT /api/v1/orders/{orderId}`：全量更新 / `PATCH` 局部更新
  - `POST /api/v1/orders/{orderId}/cancel`：表达非标准 CRUD 的动作状态变更
- 查询接口（`GET`）不得产生数据写入或状态变更副作用。

## 2. 统一响应封装

接口统一返回 `Result<T>` 结构，保持前后端契约稳定：

```json
{
  "code": "0",
  "message": "success",
  "data": {},
  "traceId": "4f8b9c2d1e0a"
}
```

- 成功固定 `code = "0"`；业务失败返回明确业务错误码（如 `"ORDER_4001"`）与可读中文提示，不透传内部异常类名或 SQL。
- 列表分页统一封装 `PageResult<T>`（包含 `records`、`total`、`pageNum`、`pageSize`），禁止把 MyBatis-Plus `IPage` / Spring `Page` 内部冗余字段直接暴露给前端。

## 3. 参数校验与边界保护

- 请求体 DTO 与查询参数必须显式标注 `@NotNull`、`@NotBlank`、`@Size`、`@Min`、`@Max`，Controller 入口必须声明 `@Valid` 或 `@Validated`。
- 分页参数强制限制上限（如 `pageSize <= 100`），防止一次请求百万行引发 OOM。
- 日期时间字段在接口边界统一使用 ISO-8601（或统一约定的 `yyyy-MM-dd HH:mm:ss` + 明确时区 `GMT+8`），禁止使用模糊毫秒时间戳与字符串混用。

## 4. 幂等性与接口文档

- 创建订单、支付回调、状态流转等关键写接口必须支持幂等（如请求头 `Idempotency-Key`、业务唯一约束或状态机乐观锁 `WHERE id = ? AND status = ?`）。
- 对外接口必须补充 OpenAPI 3（`@Tag` / `@Operation` / `@Schema`）说明字段含义与示例值。
