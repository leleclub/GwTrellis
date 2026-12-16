---
name: gw-unit-test
description: "团队单元测试设计与补齐技能。针对 Java (JUnit 5 + Mockito) 与 Vue 3 / TypeScript (Vitest) 补齐正常流、边界值与异常分支测试并运行验证命令。严禁编写只验证 Mock 的空洞测试或删除失败断言。"
---

# 单元测试设计与补齐流程（GwTrellis）

对照团队后端（`.trellis/spec/backend/testing-and-security.md`）与前端（`.trellis/spec/frontend/ui-and-performance.md`）测试规范，为当前任务改动补齐高价值单元测试。

## 执行步骤

### 1. 识别待测目标与既有测试框架
- 检查 `git diff --name-only HEAD` 中新增或修改的业务逻辑（Java Service/Manager/Domain、TS Composable/Store/Util/Component）。
- 定位项目已有测试目录与配置（`pom.xml` / `build.gradle` 或 `vitest.config.*` / `package.json`），严格复用项目既有断言库与测试工具，不擅自引入重型新依赖。

### 2. 测试用例设计清单
对每个关键方法或函数至少覆盖三类场景：
1. **正常流（Happy Path）**：核心业务规则、返回值与状态流转正确。
2. **边界条件（Boundary）**：空列表、`null`/未传可选字段、页码超限、`0` 或极值。
3. **异常与失败路径（Failure Path）**：参数非法、权限不足、外部依赖抛出异常时是否正确抛出业务异常或优雅降级。

### 3. 质量红线（反空洞测试自检）
- 采用 **AAA（Arrange → Act → Assert）** 结构，测试名称清晰表达条件与预期。
- **反空洞校验**：假想删除被测业务实现，该测试是否还能通过？如果仍能通过，说明测试只验证了 Mock 本身，必须改为校验状态变更、真实返回计算结果或关键调用参数（`argThat` / `toHaveBeenCalledWith`）。
- 禁止依赖真实数据库、真实外网或当前系统墙上时钟（优先注入 `Clock` / `vi.useFakeTimers()`）。

### 4. 执行验证并汇报
- 在对应子工程运行实际测试命令（如 `mvn test -Dtest=...` / `pnpm test` / `npm test`），仅当**最后一次修改后**实测全部通过才可报告通过；如遇环境阻塞无法运行，如实说明原因与已编写的测试范围。
