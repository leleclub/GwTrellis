# Java 单元测试与安全实践

## 1. 单元测试规范（JUnit 5 + Mockito）

- **测试金字塔优先**：核心业务逻辑集中在 Service / Domain 层，采用纯 JUnit 5 + Mockito 编写快速单测，不必要地启动完整 `@SpringBootTest` 上下文。
- **AAA 结构**：每个测试方法按 `Arrange（准备） -> Act（执行） -> Assert（断言）` 分段组织，方法名清晰表达场景与预期（如 `shouldThrowBizExceptionWhenBalanceInsufficient`）。
- **有效覆盖要求**：
  - 不仅测试正常流（Happy Path），必须覆盖边界值（空列表、`0`、最大页码）与异常流（`BizException`、外部依赖超时/异常）。
  - **禁止空洞断言（Tautological Tests）**：如果删除被测业务代码后测试依然通过，说明测试只是在验证 Mock 返回值，必须重写或补充状态/参数校验断言（如 `verify(repository).save(argThat(...))`）。
- **测试隔离**：禁止依赖真实外部数据库/Redis/外网或固定当前系统时间（使用可注入 `Clock`）；测试间不得共享可变静态状态。

## 2. Spring Boot 安全核查清单

- **鉴权注解必配**：Controller 类或方法必须显式配置鉴权（如 `@PreAuthorize` / Sa-Token `@SaCheckPermission`）；放行接口需集中登记并在 PR 中重点评审。
- **水平越权（IDOR）防御**：基于 `id` 的详情查询、编辑、删除、导出接口，必须在 Service 查询条件中绑定当前登录用户的 `tenantId` / `userId` / 所属部门权限范围。
- **批量操作与导入导出**：Excel 导入解析需限制文件大小与行数、禁用 XML 外部实体（XXE）；导出文件需防范 CSV 公式注入（对 `=`、`+`、`-`、`@` 开头单元格进行转义）。
- **生产配置安全**：关闭生产环境 Actuator 敏感端点暴露（仅开放 `health`/`info`），禁用 Swagger UI 在生产公网环境直接访问。
