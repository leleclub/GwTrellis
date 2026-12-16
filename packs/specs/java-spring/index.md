# Java / Spring Boot 后端开发规范

> 面向后端模块的 Trellis Spec 入口。每次改动 Java / Spring Boot 代码前，必须先阅读本页与对应子文档。

## 规范目录

| 文档 | 覆盖内容 | 适用场景 |
| --- | --- | --- |
| [编码与分层规范](./coding-standards.md) | 分层职责、DTO/VO/DO 隔离、异常体系与日志规范 | 所有 Java 业务模块开发 |
| [REST API 设计规范](./api-design.md) | 路由命名、统一响应体、参数校验、分页与幂等性 | 新增或调整 Controller 接口 |
| [持久化与事务规范](./persistence-and-tx.md) | MyBatis-Plus/JPA、事务边界、N+1 与索引约束 | 涉及 Mapper/Repository/事务 |
| [单元测试与安全实践](./testing-and-security.md) | JUnit 5 + Mockito 约定、RBAC/IDOR 防护与漏洞防御 | 编写测试及安全自查 |

---

## Pre-Development Checklist

- [ ] 确认改动属于哪一层（`Controller` / `Service` / `Manager` / `Mapper|Repository`），不跨层穿透职责。
- [ ] 确认入参 DTO、出参 VO 与数据库实体 DO 分离，禁止将数据库实体直接暴露给 Controller。
- [ ] 如涉及数据库结构或索引变更，已先确认字段类型、默认值、回滚脚本及兼容性。
- [ ] 如涉及异步、定时或写接口，已设计事务边界、并发锁或幂等键方案。

## Quality Check

- [ ] Controller 层不含复杂业务逻辑与直接数据库调用；所有外部输入均已加 `@Valid` / `@Validated`。
- [ ] 所有 `@Transactional` 均显式声明 `rollbackFor = Exception.class`，且事务内不包含 RPC / HTTP / 文件 IO 等长耗时操作。
- [ ] 异常通过业务异常类 + 错误码枚举抛出并由全局异常处理器捕获，无吞异常（空 `catch`）或 `e.printStackTrace()`。
- [ ] 核心 Service 分支（含异常路径与边界条件）已覆盖 JUnit 5 + Mockito 单测，且 `mvn test` / `./gradlew test` 全部通过。
- [ ] 已对照 [单元测试与安全实践](./testing-and-security.md) 检查水平越权（`tenantId`/`userId` 校验）、MyBatis `${}` 注入与日志脱敏。
