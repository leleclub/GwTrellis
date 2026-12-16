# Java / Spring Boot 编码与分层规范

## 1. 分层架构与职责边界

采用标准四层架构，调用方向严格单向向下，禁止反向依赖或跨层直调 Mapper：

1. **Controller 层**：参数校验（`@Valid`）、权限注解检查、调用 Service、封装统一响应 `Result<T>`。禁止写业务规则与事务注解。
2. **Service 层**：业务流程编排、事务控制、业务异常抛出、领域状态转换。
3. **Manager 层（可选，推荐用于复杂业务）**：封装跨多个 DAO 的组合查询、第三方 RPC/HTTP 客户端防腐层、缓存读写策略。
4. **Repository / Mapper 层**：纯数据访问与 SQL 映射，禁止包含业务条件判断或 HTTP 上下文依赖。

## 2. 对象模型隔离（DTO / BO / VO / DO）

- `*Req` / `*Command` / `*Query`（DTO）：仅用于接收外部请求或查询条件，包含校验注解。
- `*VO` / `*Resp`（VO）：仅用于对外返回，禁止包含密码哈希、内部逻辑删除标志等敏感/内部字段。
- `*Entity` / `*DO`（DO）：严格映射数据库表结构，**禁止直接作为 Controller 入参或返回值**。
- 对象转换建议使用 MapStruct（编译期生成，类型安全）或显式静态工厂方法，避免大面积反射 `BeanUtils.copyProperties` 掩盖字段缺失。

## 3. Java 17+ 编码约定

- 不可变 DTO / 响应模型优先使用 `record` 或构造器不可变对象；集合返回禁止返回 `null`，空集合统一返回 `List.of()` / `Collections.emptyList()`。
- 禁用魔法值与魔法数字，状态机与业务类型统一收口为实现基础接口的 `enum`。
- 资源流（Stream / Connection / Reader）必须使用 `try-with-resources` 自动关闭。
- 尽量使用构造器注入（或 Lombok `@RequiredArgsConstructor` + `private final` 字段），**禁止字段注入（`@Autowired private ...`）**，以便脱离 Spring 容器进行纯单测。

## 4. 异常与日志规范

- **业务异常体系**：定义统一的 `BizException(ErrorCode code, String detail)` 与枚举 `ErrorCode`；预期业务校验失败抛 `BizException`，而非返回 `null` 或布尔值让上层猜测。
- **禁止吞异常**：`catch` 块必须记录带上下文的日志或包装后重新抛出；严禁 `e.printStackTrace()` 与 `System.out.println`。
- **SLF4J 规范**：统一使用 `@Slf4j` 与参数化占位符 `log.info("创建订单成功, orderNo={}, userId={}", orderNo, userId)`，禁止字符串拼接；日志严禁打印 Token、密码、完整证件号。
