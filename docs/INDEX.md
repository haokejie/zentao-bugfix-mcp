# 文档索引

本目录只保留当前有效的项目级文档和自动生成的 REST v1 接口目录。阶段任务、历史计划和验收记录统一放在 `task/`。

## 推荐阅读顺序

1. [REQUIREMENTS.md](REQUIREMENTS.md)：需求边界、API 准入、安全规则和验收标准。
2. [DEVELOPMENT.md](DEVELOPMENT.md)：开发 MCP tool、改配置、读禅道源码、验证和发布时必须遵守的规范。
3. [TOOL_CONTRACT.md](TOOL_CONTRACT.md)：当前 MCP tools 的输入、输出和行为约束。
4. [DEPLOYMENT.md](DEPLOYMENT.md)：stdio npm 和 HTTP MCP 容器发布部署说明。
5. [ZENTAO_API_V1.md](ZENTAO_API_V1.md)：从禅道 22.1 源码生成的 REST v1 路由目录。
6. [../apps/zentao-fix-bug/SKILL.md](../apps/zentao-fix-bug/SKILL.md)：可选 Codex skill；其模块同时供 MCP 内置 workflow guide 使用。

## 文档职责

| 文档 | 职责 | 更新时机 |
| --- | --- | --- |
| `README.md` | 项目入口、安装、运行和 MCP 配置示例 | 对外使用方式变化时 |
| `AGENTS.md` | Agent 在本仓库工作时必须遵守的项目级规则 | 开发流程或安全边界变化时 |
| `docs/REQUIREMENTS.md` | 需求、非目标、API 准入、验收标准 | 业务边界或阶段目标变化时 |
| `docs/DEVELOPMENT.md` | 具体开发规范和验证流程 | 新增架构约束、工具开发流程或安全要求时 |
| `docs/TOOL_CONTRACT.md` | MCP tool 契约 | 新增、删除或修改 tool 行为时 |
| `docs/DEPLOYMENT.md` | stdio npm 与 HTTP MCP 容器部署 | 发布形态、部署方式或安全要求变化时 |
| `docs/ZENTAO_API_V1.md` | 禅道 REST v1 catalog 文档 | 重新生成 catalog 时 |
| `apps/zentao-fix-bug/SKILL.md` | Codex skill 主入口和 workflow guide 模块索引 | Bug 修复工作流、API 使用策略或写操作规则变化时 |
| `task/README.md` | 任务文档索引，区分当前有效、归档和过时任务 | 阶段拆解或执行状态变化时 |
| `task/PUBLISH_DEPLOYMENT_PLAN.md` | 当前多应用拆分、stdio npm、HTTP MCP 容器发布任务 | 发布架构或验收状态变化时 |
| `task/HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md` | HTTP MCP 附件下载短期 URL 和流式代理任务 | 附件下载语义变化时 |

## 已删除的过时文档

| 文档 | 处理 | 原因 |
| --- | --- | --- |
| `docs/PLAN.md` | 已删除 | 早期单 MCP/工作流规划，已被 `task/` 中的 P8/P10 任务和 `docs/DEPLOYMENT.md` 取代 |

## 事实来源优先级

1. 禅道源码：`<zentao-source-root>`；本机真实路径见已忽略的 `.codex/project-conventions.md`。
2. 本地生成的 API catalog：`packages/zentao-core/data/zentao-api-v1-catalog.json`。
3. 本地生成的接口文档：`docs/ZENTAO_API_V1.md`。
4. 项目需求、开发规范、工具契约和部署文档。

`dev/api` 页面和 `db/api/16.0/*` 演示数据只能作为文案参考，不能作为可调用接口的事实依据。

## 常用命令

```bash
pnpm install
pnpm typecheck
pnpm build:skill
pnpm build:mcp
pnpm build:mcp-http
pnpm build:admin-web
pnpm build:web
```

重新生成禅道 REST v1 catalog：

```bash
node packages/zentao-core/scripts/extract-zentao-api-v1.mjs "/absolute/path/to/zentaopms"
```

也可设置 `ZENTAO_SOURCE_ROOT` 后不传参数执行；完整说明见 `docs/DEVELOPMENT.md`。
