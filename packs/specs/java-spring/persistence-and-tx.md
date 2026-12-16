# 持久化与事务规范

## 1. `@Transactional` 使用规则与常见陷阱

- **必须显式指定回滚范围**：`@Transactional(rollbackFor = Exception.class)`，防止受检异常导致事务不回滚。
- **避免事务失效**：同类内部 `this.method()` 调用会绕过 Spring AOP 代理导致 `@Transactional` 失效；应拆分至独立 Bean 或通过设计避免自调用。
- **禁止长事务**：事务内严禁执行 HTTP/RPC 远程调用、发送 MQ 消息（应在事务提交后通过 `TransactionSynchronizationManager.registerSynchronization` 或本地消息表发送）、文件上传下载或大量循环睡眠。
- **只读查询**：纯复杂查询方法标注 `@Transactional(readOnly = true)`，帮助连接池与底层优化。

## 2. SQL 与 ORM 规范

- **严禁循环查库（N+1 问题）**：禁止在 `for` 循环中调用 Mapper/Repository；应改为批量 `IN` 查询（单批不超过 500 条）并在内存中以 `Map` 组装。
- **禁止 `SELECT *`**：显式列出业务所需列；避免大字段（`TEXT` / `BLOB`）随常规列表查询被拉取。
- **防注入约定**：MyBatis XML 中参数一律使用 `#{param}`；动态排序必须通过代码中的允许字段白名单映射后再拼接，严禁直接接收前端字段名放入 `${orderBy}`。
- **更新安全**：`UPDATE` 与 `DELETE` 必须带精准 `WHERE` 条件及逻辑删除/租户过滤检查，禁止无条件更新全表。

## 3. 索引、锁与表结构演进

- 高频查询条件（`tenant_id`、`status`、`created_at`、关联外键）必须评估联合索引最左前缀原则，避免在索引列上使用函数或前导模糊查询 `LIKE '%xxx'`。
- 高并发库存扣减、余额变更或状态抢占必须使用数据库乐观锁（`version` / `status` CAS 条件更新）或分布式锁（锁释放须在事务提交之后）。
- DDL 变更须保持向前兼容（先加可空字段或默认值，再改代码，最后清理旧字段），以支持灰度平滑发布。
