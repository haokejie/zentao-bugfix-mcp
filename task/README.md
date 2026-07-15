# 开发任务规划

本目录用于沉淀 `zentao-bugfix-mcp` 后续开发任务、目标架构、测试方案和验收标准。

## 文档状态

| 文档 | 状态 | 说明 |
| --- | --- | --- |
| [BUG_CONFIRM_RESOLVE_TOOLS_PLAN.md](BUG_CONFIRM_RESOLVE_TOOLS_PLAN.md) | 已实现，待联调验收 | P13 新增 `zentao_confirm_bug` 和 `zentao_resolve_bug` 两个 Bug 状态场景工具，封装 REST v1 confirm/resolve route |
| [MY_WORK_TOOL_PLAN.md](MY_WORK_TOOL_PLAN.md) | 已实现，待真实页面对比验收 | P12 新增 `zentao_list_my_work` 只读工具，支持不传产品 ID 查询当前用户我的工作列表，默认 mode 为 `bug` |
| [P11_HTTP_MCP_FASTIFY_REFACTOR_PLAN.md](P11_HTTP_MCP_FASTIFY_REFACTOR_PLAN.md) | 已完成 | HTTP MCP 从原生 `node:http` 干净重构为 Fastify 的架构、目录、进度、测试和验收记录 |
| [PUBLISH_DEPLOYMENT_PLAN.md](PUBLISH_DEPLOYMENT_PLAN.md) | 当前有效 | P8 多应用拆分、stdio npm、HTTP MCP 容器发布方案和验收记录 |
| [HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md](HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md) | 当前有效 | P10 HTTP MCP 附件下载改为短期 URL 和流式代理 |
| [ADMIN_LOG_TIME_FORMAT_PLAN.md](ADMIN_LOG_TIME_FORMAT_PLAN.md) | 已完成归档 | P9 后台请求日志时间格式统一为 `YYYY-MM-DD HH:mm:ss` |
| [ONLINE_MCP_HTTP_PLAN.md](ONLINE_MCP_HTTP_PLAN.md) | 历史参考，部分过时 | P7 在线 MCP 方案已被 P8/P10 落地结果修订；其中“未开始/部分完成”等状态不再代表当前进度 |
| [TEST_ACCEPTANCE.md](TEST_ACCEPTANCE.md) | 历史参考，部分过时 | P0-P6 验收基线；最新发布验收以 P8/P10 和 `docs/DEPLOYMENT.md` 为准 |
| [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) | 历史参考，部分过时 | P0-P6 开发计划；其中 `packages/mcp` 等旧路径已被 P8 多应用架构取代 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 已被取代 | 早期目标架构草案；当前架构以 P8 文档和实际 `apps/*`、`packages/*` 为准 |
| [PROJECT_ANALYSIS.md](PROJECT_ANALYSIS.md) | 已被取代 | 早期项目分析和 workspace 初版建议；当前结构已由 P8 完成重构 |

## 当前有效事实

- 当前项目结构以 `apps/mcp-stdio`、`apps/mcp-http`、`apps/debug-api`、`apps/web`、`apps/admin-web`、`packages/zentao-core`、`packages/mcp-tools` 为准。
- `stdio MCP` 作为 npm 包发布，入口是 `zentao-bugfix-mcp`。
- `HTTP MCP` 作为容器镜像发布，入口是 `/mcp`，后台页面在 `/`，后台 API 在 `/api/*`。
- `debug-api` 和 `web` 只作为本地开发调试能力，默认不作为正式发布物。
- HTTP MCP 附件下载返回短期 `downloadUrl`，通过 `/files/download` 实时代理 stream；stdio 附件下载才返回本机 `localPath`。
- P12 已新增 `zentao_list_my_work`，以 REST v1 `/user?fields=...` 读取当前登录用户的我的工作列表，默认不传参数时查询“指派给我的 Bug”。
- P13 已新增 `zentao_confirm_bug` 和 `zentao_resolve_bug`，分别封装 REST v1 `POST /bugs/:id/confirm` 和 `POST /bugs/:id/resolve`。

## 当前结论

- 当前项目已经具备 stdio MCP、Streamable HTTP MCP、TypeScript 打包和 11 个已注册 tools。
- 为了支持 Vue/Vite 前端调试页、HTTP API 调试服务和 MCP 服务独立打包，项目已重构为 `pnpm workspace`。
- MCP tools 已抽出 `ZentaoService` 服务层，Debug HTTP 服务已提供本地 API 调试入口。
- MCP 服务、Web 前端和调试 HTTP 服务应边界清晰：
  - MCP stdio 面向 AI 客户端。
  - MCP Streamable HTTP 面向在线或远程 MCP 客户端。
  - 在线后台管理面向管理员，先支持禅道配置、连接测试和请求日志。
  - Debug HTTP 服务面向本地开发和前端调试。
  - Vue/Vite 前端只作为本地调试控制台，不参与 MCP 协议。
- 调试前端使用 Vue 3 + Vite + TypeScript；在线后台管理使用 Vue 3 + Vite + TypeScript + Naive UI。
- P7 已完成在线 MCP 和后台管理 MVP；其中关于“多应用深拆待后续”的历史描述已被 P8 取代。
- P8 发布部署规划已拆分两条正式发布线：`stdio MCP` 走 npm 包，`HTTP MCP` 走容器镜像；Debug API 和调试 Web 默认只作为本地开发能力。
- P8 已落地 `packages/zentao-core`、`packages/mcp-tools`、`apps/mcp-stdio`、`apps/mcp-http`、`apps/debug-api` 和 `deploy/mcp-http`，并通过 stdio smoke、HTTP smoke、Docker smoke 和 npm pack 检查。
- P9 要求后台请求日志时间展示统一为 `YYYY-MM-DD HH:mm:ss`，由 `apps/admin-web` 使用 `dayjs` 在展示层格式化。
- P10 已修正 HTTP MCP 附件下载语义：stdio 继续返回本机 `localPath`，HTTP MCP 返回一次性短期 `downloadUrl` 并通过 `/files/download` 实时代理 stream。
- P11 已将 `apps/mcp-http` 从原生 `node:http` 干净重构为 Fastify，只保持外部访问契约和部署入口稳定，不保留内部历史兼容层。

## 已完成的历史执行顺序

以下顺序是早期执行路线，目前已完成或被后续任务取代，不再作为当前待办：

1. 完善 Vue/Vite 前端，通过 Vite dev server 调用 Debug HTTP API。
2. 补测试、验收脚本和真实禅道联调流程。
3. 根据禅道源码继续确认 Bug 列表、详情、附件和评论字段映射。
4. 按 [ONLINE_MCP_HTTP_PLAN.md](ONLINE_MCP_HTTP_PLAN.md) 推进在线 MCP Streamable HTTP 和后台管理。
5. 按 [PUBLISH_DEPLOYMENT_PLAN.md](PUBLISH_DEPLOYMENT_PLAN.md) 完成 stdio npm 和 HTTP MCP 容器发布收口。
