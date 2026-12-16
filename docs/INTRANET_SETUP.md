# 内网部署、私有源发布与 CI 接入指南

## 1. 在内网分发 `gw-trellis`

### 方式 A：发布到内网 npm 私有源（Nexus / Verdaccio）
1. 参考根目录 [`.npmrc.example`](../.npmrc.example) 配置内网 registry 与认证信息。
2. 如需改用企业内网作用域包名（如 `@gw/trellis`），在 `package.json` 调整 `"name"` 后执行：
   ```bash
   npm publish --registry https://nexus.internal.example.com/repository/npm-hosted/
   ```
3. 开发者侧全局安装：
   ```bash
   npm install -g gw-trellis --registry https://nexus.internal.example.com/repository/npm-group/
   ```

### 方式 B：直接通过内部 GitLab / Gitea 仓库安装
```bash
npm install -g git+https://gitlab.internal.example.com/platform/GwTrellis.git
```

---

## 2. 业务仓库配置集成开关与环境变量

执行 `gw-trellis init` 后，会在业务仓库生成 `.trellis/gw-config.json`。按需开启对应适配器并在本机或 CI/CD Secret 中注入环境变量：

| 适配器 | `gw-config.json` 示例配置 | 需设置的环境变量 |
| --- | --- | --- |
| 消息通知（飞书/企微/钉钉） | `"notify": { "enabled": true, "provider": "feishu", "webhookEnv": "GW_NOTIFY_WEBHOOK", "secretEnv": "GW_NOTIFY_SECRET" }` | `GW_NOTIFY_WEBHOOK`、可选 `GW_NOTIFY_SECRET` |
| 需求单（禅道/Jira/自定义） | `"issueTracker": { "enabled": true, "provider": "zentao", "baseUrl": "https://zentao.internal", "tokenEnv": "GW_ISSUE_TOKEN" }` | `GW_ISSUE_TOKEN` |
| 代码平台（GitLab/Gitea MR） | `"gitPlatform": { "enabled": true, "provider": "gitlab", "baseUrl": "https://gitlab.internal", "projectId": "123", "tokenEnv": "GW_GIT_TOKEN" }` | `GW_GIT_TOKEN` |

> 安全提示：`.trellis/gw-config.json` 可以提交进业务仓库共享，但 **仅存放环境变量名称与非敏感配置**，切勿直接写入真实 Token 或带密钥的 Webhook URL。

---

## 3. 在 CI 流水线中做门禁巡检

在 GitLab CI / Jenkins / GitHub Actions 中加入以下校验步骤，确保团队仓库的 `.trellis/` 规范与托管文件未被误删或破坏：

```bash
# 严格模式校验：发现 .trellis 缺失、gw-config.json 损坏或托管文件缺失时非零退出
gw-trellis doctor --strict
```

配合调试钩子可使用 `--dry-run` 验证载荷格式而不产生真实外呼：

```bash
node ./.trellis/scripts/gw/on-task-event.mjs after_finish --task ./.trellis/tasks/01-demo/task.json --dry-run
```
