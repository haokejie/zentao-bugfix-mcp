# P7 在线 MCP Streamable HTTP 应用开发任务

> 文档状态：历史参考，部分过时。
>
> 本文是 P7 设计和执行过程记录。文中“未开始”“部分完成”“后续接入”等状态是当时记录，不再代表当前进度。P8 已完成多应用拆分、HTTP MCP 容器化、Admin Web 挂载和发布文档；P10 已修正 HTTP MCP 附件下载语义。当前有效状态以 [PUBLISH_DEPLOYMENT_PLAN.md](PUBLISH_DEPLOYMENT_PLAN.md)、[HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md](HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md) 和 [README.md](README.md) 为准。

## 1. 任务目标

在现有 `pnpm workspace` 基础上，新增可独立部署的在线 MCP 应用，使项目同时支持：

- 本地 MCP stdio：供 Codex、Cursor、Claude Code 等本地 AI 客户端启动子进程调用。
- 在线 MCP Streamable HTTP：供支持远程 MCP 的客户端通过 HTTP 连接。
- 在线后台管理：供管理员配置禅道连接、基础安全开关并查看请求日志。
- Debug HTTP API：供本地开发、curl/Postman 和 Vue 调试控制台调用，不作为 MCP 协议。
- Vue/Vite 调试控制台：供开发联调 REST v1 catalog、Bug 场景和写入 dry-run。

核心原则：

- `stdio` 和 `Streamable HTTP` 都是正式 MCP transport，但二者是不同部署形态。
- Debug HTTP 不是 MCP 协议，只是本地调试 API。
- 禅道访问、catalog、tools、字段归一化、安全开关只实现一份，不能在多个应用中复制业务逻辑。
- 后台管理先做最小可用集：禅道账号密码配置、连接测试、请求日志查询。核心稳定后再规划用户体系、审计、告警和多租户。
- 不修改禅道源码；禅道源码只作为只读分析依据。
- 在线部署默认更保守：未显式开启时只读，写接口默认关闭。

## 2. 当前状态

| 模块 | 当前状态 | 说明 |
| --- | --- | --- |
| MCP stdio | 已完成 | `apps/mcp-stdio/src/main.ts` 通过 `StdioServerTransport` 启动 |
| Debug HTTP | 已完成 | `apps/debug-api/src/debug-server.ts` 提供 `/api/*` 调试接口 |
| Vue Web | 已完成 | `apps/web` 通过 Vite 调试 Debug HTTP |
| REST v1 catalog | 已完成 | 142 routes，135 implemented，7 missing |
| 在线 MCP HTTP | 未开始 | 需要新增 Streamable HTTP transport 和部署边界 |
| 后台管理 | 未开始 | 需要新增基础配置、请求日志和 Vue/Naive UI 页面 |

## 3. 目标架构

最终推荐目录：

```text
zentao-bugfix-mcp/
├── apps/
│   ├── mcp-stdio/
│   │   ├── src/main.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── tsup.config.ts
│   ├── mcp-http/
│   │   ├── src/main.ts
│   │   ├── src/http-auth.ts
│   │   ├── src/http-origin.ts
│   │   ├── src/admin-api.ts
│   │   ├── src/request-log.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── tsup.config.ts
│   ├── admin-web/
│   │   ├── src/
│   │   │   ├── pages/
│   │   │   ├── components/
│   │   │   ├── services/
│   │   │   └── main.ts
│   │   ├── index.html
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── vite.config.ts
│   ├── debug-api/
│   │   ├── src/main.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── tsup.config.ts
│   └── web/
│       ├── src/
│       ├── package.json
│       └── vite.config.ts
├── packages/
│   ├── zentao-core/
│   │   ├── src/config.ts
│   │   ├── src/config-store.ts
│   │   ├── src/request-log-store.ts
│   │   ├── src/services/zentao-service.ts
│   │   ├── src/zentao/client.ts
│   │   ├── src/zentao/catalog.ts
│   │   ├── src/zentao/normalizers.ts
│   │   ├── src/utils/result.ts
│   │   ├── data/zentao-api-v1-catalog.json
│   │   └── scripts/extract-zentao-api-v1.mjs
│   ├── mcp-tools/
│   │   ├── src/create-mcp-server.ts
│   │   ├── src/register-tools.ts
│   │   └── src/version.ts
│   └── shared/
│       └── src/
├── docs/
├── task/
├── package.json
└── pnpm-workspace.yaml
```

第一阶段不强制一次性完成大拆包。为了降低风险，可以先在 `packages/mcp` 内新增 `createMcpServer()` 和 `streamable-http-server.ts`，跑通在线 MCP 后，再迁移为 `apps/* + packages/*` 的最终结构。

推荐演进路线：

```text
阶段 A：在 packages/mcp 内抽公共 MCP server factory，新增 Streamable HTTP 入口
阶段 B：补在线后台管理 API、配置存储、请求日志和 admin-web
阶段 C：把 stdio、mcp-http、debug-api、admin-web 拆成 apps，packages/mcp 保留为核心包或拆为 zentao-core/mcp-tools
阶段 D：完善部署配置、认证、限流、日志和 e2e 验收
```

## 4. 应用职责

| 应用/包 | 职责 | 禁止事项 |
| --- | --- | --- |
| `apps/mcp-stdio` | 启动 stdio MCP，适合本地 AI 客户端 | 不监听 HTTP，不写业务逻辑 |
| `apps/mcp-http` | 启动 Streamable HTTP MCP，提供在线后台 API 和请求日志采集 | 不提供 Debug REST API，不绕过认证和 Origin 校验 |
| `apps/admin-web` | Vue/Vite/Naive UI 后台管理页面 | 不直接访问禅道，不保存明文凭证到浏览器 |
| `apps/debug-api` | 提供 `/api/*` 调试接口，供 Web 和手工 API 调试 | 不宣称为 MCP 协议，不暴露公网默认配置 |
| `apps/web` | Vue/Vite 调试控制台 | 不直接访问禅道，不保存 token/密码 |
| `packages/zentao-core` | 禅道配置、配置存储、请求日志存储、HTTP client、service、catalog、normalizer、错误 envelope | 不依赖 MCP SDK，不依赖 Web UI |
| `packages/mcp-tools` | MCP server factory、tool 注册、tool schema | 不直接读环境变量，不复制禅道 HTTP 逻辑 |
| `packages/shared` | 可选共享类型、常量、契约 | 不放运行时副作用 |

## 5. 协议边界

### 5.1 MCP stdio

- 入口：`apps/mcp-stdio` 或现有 `apps/mcp-stdio/bin/zentao-bugfix-mcp.js`。
- Transport：`StdioServerTransport`。
- 日志只能写 `stderr`，不能向 `stdout` 输出非 MCP JSON-RPC 内容。
- 适用场景：本机开发、本机 AI 客户端、本地安全环境。

### 5.2 MCP Streamable HTTP

- 入口：`apps/mcp-http`。
- Transport：`StreamableHTTPServerTransport`。
- Endpoint：默认 `POST /mcp` 和 `GET /mcp`。
- `POST /mcp` 处理 MCP JSON-RPC 请求。
- `GET /mcp` 用于可选 SSE stream；初期可由 SDK transport 处理，若不支持独立 SSE，必须按协议返回明确错误。
- 后台管理 API 使用 `/api/*`，必须独立鉴权，不能混入 MCP JSON-RPC endpoint。
- 后台静态页面可由 `apps/admin-web` 单独部署，也可在在线 MCP 进程中挂载到 `/`。
- 适用场景：远程 MCP、容器部署、内网服务网关、未来公网部署。

### 5.3 Debug HTTP

- 入口：`apps/debug-api` 或现有 `apps/debug-api/bin/zentao-bugfix-debug.js`。
- Endpoint：`/api/health`、`/api/catalog/search`、`/api/rest/call`、`/api/bugs` 等。
- 返回：`ToolEnvelope`。
- 用途：调试和验证，不是 MCP transport。

## 6. 在线 MCP 安全规范

在线 MCP 默认按生产安全边界设计，即使当前只部署在内网。

必做：

- `ZENTAO_MCP_HTTP_HOST` 默认 `127.0.0.1`，只有显式配置才允许 `0.0.0.0`。
- 所有 `/mcp` 请求必须校验 `Origin`，允许列表来自 `ZENTAO_MCP_ALLOWED_ORIGINS`。
- 所有 `/mcp` 请求必须认证，第一阶段使用 Bearer token：`Authorization: Bearer ${ZENTAO_MCP_HTTP_AUTH_TOKEN}`。
- 所有 `/api/*` 请求必须认证，第一阶段使用后台登录 session 或 `ZENTAO_ADMIN_TOKEN`。
- 未配置 `ZENTAO_MCP_HTTP_AUTH_TOKEN` 时，`mcp-http` 不允许以非 localhost host 启动。
- 未配置 `ZENTAO_ADMIN_PASSWORD` 或 `ZENTAO_ADMIN_TOKEN` 时，后台管理只能监听 localhost，不能开放到非本机地址。
- 写操作默认关闭；在线部署默认 `ZENTAO_ALLOW_ALL_REST_WRITE=false`。
- `dryRun=true` 永远不发真实写请求。
- 请求体大小限制默认 1MB。
- 记录请求日志时不得输出禅道 token、密码、附件内容和完整 Authorization header。
- 错误返回不泄露内部路径、token 或 cookie。
- 后台 API 返回配置时必须脱敏 `password`、`token`、`authKey`、`Authorization`。
- 配置和日志文件必须写在 `ZENTAO_DATA_DIR` 下，禁止写入仓库目录。

暂不做：

- OAuth 动态注册。
- 多租户账号隔离。
- 服务端主动通知和长任务队列。
- 浏览器内直接调用 MCP endpoint。

## 7. 后台管理 MVP 范围

后台管理先服务在线部署的稳定性，不做复杂管理系统。

### 7.1 配置管理

需要支持的基础配置：

| 配置项 | 必填 | 说明 |
| --- | --- | --- |
| `baseUrl` | 是 | 禅道地址，例如 `http://<zentao-host>` |
| `account` | 是 | 禅道账号 |
| `password` | 账号模式必填 | 禅道密码，API 返回时永远脱敏 |
| `token` | 可选 | 禅道 token，优先级高于账号密码 |
| `allowAllRestWrite` | 否 | 默认 `false`，控制真实 POST/PUT/DELETE |
| `allowedProducts` | 否 | 产品 allowlist |
| `allowedProjects` | 否 | 项目 allowlist |
| `allowedExecutions` | 否 | 执行 allowlist |
| `attachmentDir` | 否 | 附件下载目录 |

配置来源优先级：

1. 环境变量，适合容器和生产固定部署。
2. 后台配置文件，适合内网在线服务。
3. 代码默认值。

MVP 存储策略：

- 使用 `ZENTAO_DATA_DIR/config/runtime-config.json` 保存后台配置。
- 文件权限尽量设置为 `0600`。
- 如果设置 `ZENTAO_CONFIG_SECRET`，密码和 token 需要加密保存。
- 如果未设置 `ZENTAO_CONFIG_SECRET`，允许在内网测试环境明文保存，但文档必须明确该模式不适合公网或多人共享服务器。
- 后台保存配置后，在线 MCP runtime 应重新创建 `ZentaoClient`/`ZentaoService` 或刷新配置缓存。

后台配置 API：

| Method | Path | 说明 |
| --- | --- | --- |
| `GET` | `/api/config` | 读取脱敏配置 |
| `PUT` | `/api/config` | 保存配置 |
| `POST` | `/api/config/test` | 使用当前或提交的配置测试禅道连接 |
| `POST` | `/api/config/reload` | 重新加载 runtime 配置 |

### 7.2 请求日志

需要记录的请求范围：

- `/mcp` MCP initialize、listTools、callTool。
- MCP tool 调用，至少记录 tool name、ok/error、耗时。
- `/api/config/test` 等后台关键操作。
- 可选记录 Debug HTTP，但第一阶段不强制。

日志字段：

| 字段 | 说明 |
| --- | --- |
| `id` | 日志 ID |
| `timestamp` | ISO 时间 |
| `source` | `mcp-http`、`admin-api`、`debug-api` |
| `clientIp` | 客户端 IP，反向代理场景受 `ZENTAO_MCP_TRUST_PROXY` 控制 |
| `userAgent` | User-Agent 摘要 |
| `method` | HTTP method |
| `path` | HTTP path |
| `mcpMethod` | MCP JSON-RPC method，例如 `tools/call` |
| `toolName` | MCP tool name |
| `restRoute` | 被调用的禅道 REST v1 route |
| `dryRun` | 是否 dry-run |
| `status` | `ok` 或 `error` |
| `errorCode` | 稳定错误码 |
| `durationMs` | 耗时 |

日志脱敏规则：

- 不记录 `password`、`token`、`authKey`、`Authorization`、Cookie。
- body 只记录摘要，不记录完整请求体。
- 写操作 body 默认不落盘，只记录 route、字段名、dryRun、结果。

MVP 存储策略：

- 使用 `ZENTAO_DATA_DIR/logs/request-YYYY-MM-DD.jsonl` 按日追加。
- 提供最近 N 条查询和简单过滤。
- 默认保留 14 天或最大 100MB，超过后由启动时或定时任务清理。

请求日志 API：

| Method | Path | 说明 |
| --- | --- | --- |
| `GET` | `/api/logs/requests` | 查询请求日志，支持分页和过滤 |
| `GET` | `/api/logs/requests/:id` | 查看单条日志详情 |
| `DELETE` | `/api/logs/requests` | 清理日志，MVP 可只允许清理测试环境 |

### 7.3 后台页面

技术栈：

- Vue 3。
- Vite。
- TypeScript。
- Naive UI。当前确认 `naive-ui@2.44.1`，peer dependency 为 `vue ^3.0.0`。

页面范围：

| 页面 | 功能 |
| --- | --- |
| 登录页 | 输入后台密码或 token，建立后台 session |
| 概览页 | 显示 MCP HTTP 状态、禅道连接状态、catalog 统计、写操作开关 |
| 禅道配置页 | 编辑 `baseUrl`、账号、密码/token、allowlist、附件目录 |
| 连接测试页 | 测试 token 获取、`GET /products`、catalog 状态 |
| 请求日志页 | 表格查看最近请求，按状态、tool、时间过滤 |
| 日志详情抽屉 | 展示脱敏后的请求摘要、错误码、耗时、route |

UI 规范：

- 后台是运维配置工具，界面保持密集、清晰、低装饰。
- 使用 Naive UI 的 `n-layout`、`n-menu`、`n-form`、`n-data-table`、`n-drawer`、`n-alert`、`n-tag`、`n-switch`。
- 密码和 token 默认以密码框显示，只允许用户重新输入，不从 API 返回明文。
- 写操作开关使用明显的风险提示和二次确认。
- 日志表格默认按时间倒序，错误状态用颜色标记，但不使用大面积警告色背景。

## 8. 环境变量规范

| 变量 | 默认值 | 用途 |
| --- | --- | --- |
| `ZENTAO_MCP_HTTP_HOST` | `127.0.0.1` | 在线 MCP HTTP 监听地址 |
| `ZENTAO_MCP_HTTP_PORT` | `4333` | 在线 MCP HTTP 端口 |
| `ZENTAO_MCP_HTTP_PATH` | `/mcp` | MCP endpoint |
| `ZENTAO_MCP_HTTP_AUTH_TOKEN` | 空 | Bearer token，非 localhost 部署必填 |
| `ZENTAO_MCP_ALLOWED_ORIGINS` | 空 | 逗号分隔 Origin allowlist |
| `ZENTAO_MCP_TRUST_PROXY` | `false` | 是否信任反向代理头 |
| `ZENTAO_MCP_REQUEST_BODY_LIMIT` | `1048576` | 请求体最大字节数 |
| `ZENTAO_MCP_SESSION_MODE` | `stateless` | 初期默认 stateless，后续可选 stateful |
| `ZENTAO_DATA_DIR` | `/tmp/zentao-bugfix-mcp-data` | 在线配置和请求日志目录 |
| `ZENTAO_CONFIG_SECRET` | 空 | 配置加密密钥，生产建议必填 |
| `ZENTAO_ADMIN_PASSWORD` | 空 | 后台登录密码 |
| `ZENTAO_ADMIN_TOKEN` | 空 | 后台 API token，适合脚本调用 |
| `ZENTAO_REQUEST_LOG_RETENTION_DAYS` | `14` | 请求日志保留天数 |
| `ZENTAO_REQUEST_LOG_MAX_MB` | `100` | 请求日志最大容量 |

已有禅道配置继续复用：

- `ZENTAO_BASE_URL`
- `ZENTAO_ACCOUNT`
- `ZENTAO_PASSWORD`
- `ZENTAO_TOKEN`
- `ZENTAO_ALLOW_ALL_REST_WRITE`
- `ZENTAO_ATTACHMENT_DIR`

## 9. 开发阶段和进度

| 阶段 | 名称 | 状态 | 目标 |
| --- | --- | --- | --- |
| P7-0 | 方案设计 | 已完成 | 明确在线 MCP、后台管理、目录、职责、安全和验收 |
| P7-1 | MCP server factory 抽取 | 已完成 | `createMcpServer()` 统一注册 tools，stdio/http 共用 |
| P7-2 | Streamable HTTP 入口 | 已完成 | 新增 `/mcp` 标准 MCP endpoint |
| P7-3 | 在线安全中间件 | 已完成 | Origin、Bearer token、host 限制、body limit、日志脱敏 |
| P7-4 | 后台配置和日志 API | 已完成 | 配置存储、连接测试、请求日志、日志查询 |
| P7-5 | Naive UI 后台页面 | 已完成 | 登录、概览、禅道配置、连接测试、请求日志 |
| P7-6 | Workspace 多应用整理 | 部分完成 | 已新增 `apps/admin-web`；stdio/http/debug 深拆待后续 |
| P7-7 | 脚本和打包 | 部分完成 | 已补 MCP HTTP 和 Admin Web 脚本；多 app 拆分后继续补齐 |
| P7-8 | 自动化测试 | 部分完成 | 已补 Streamable HTTP、后台配置和日志 API 测试 |
| P7-9 | 部署文档和验收 | 未开始 | Docker/PM2/Node 部署示例，内网联调记录 |

## 10. 详细开发任务

### P7-1 MCP server factory 抽取

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P7-1-1 | 新增 `createMcpServer()` | 已完成 | 可注入 `ZentaoService` 并注册全部 tools |
| P7-1-2 | stdio 入口改用 factory | 已完成 | `StdioServerTransport` 行为不变 |
| P7-1-3 | 抽出 service 创建函数 | 已完成 | `createZentaoRuntime()` 和可重载 runtime |
| P7-1-4 | 补充 unit/smoke 测试 | 已完成 | `listTools` 仍返回 7 个 tools |

验收：

- `pnpm test:mcp-smoke` 通过。
- `pnpm typecheck` 通过。
- `pnpm build:mcp` 通过。

### P7-2 Streamable HTTP 入口

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P7-2-1 | 新增 HTTP MCP server 文件 | 已完成 | `apps/mcp-http/src/mcp-http-server.ts` |
| P7-2-2 | 接入 `StreamableHTTPServerTransport` | 已完成 | `/mcp` 可处理 MCP initialize/listTools/callTool |
| P7-2-3 | 配置 host/port/path | 已完成 | `ZENTAO_MCP_HTTP_*` 环境变量 |
| P7-2-4 | 增加 health endpoint | 已完成 | `GET /healthz` 仅返回进程健康，不暴露敏感配置 |

验收：

- MCP Streamable HTTP client 可完成 initialize。
- MCP Streamable HTTP client 可 `listTools`。
- 可通过 HTTP MCP 调用 `zentao_search_api`。
- 非 `/mcp` 路由返回 404，`/healthz` 例外。

### P7-3 在线安全中间件

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P7-3-1 | Origin allowlist | 已完成 | 拒绝非 allowlist Origin |
| P7-3-2 | Bearer token 认证 | 已完成 | 缺失或错误 token 返回 401 |
| P7-3-3 | host 启动保护 | 已完成 | 非 localhost 且无 auth token 时拒绝启动 |
| P7-3-4 | 请求体大小限制 | 已完成 | 超限返回 413 |
| P7-3-5 | 日志脱敏 | 已完成 | Authorization、token、password 不入日志 |

验收：

- 未带 Authorization 调 `/mcp` 返回 401。
- 非允许 Origin 返回 403。
- `ZENTAO_MCP_HTTP_HOST=0.0.0.0` 且无 auth token 时进程启动失败。
- 写操作未开启时真实 POST/PUT/DELETE 返回 `ZENTAO_REST_WRITE_FORBIDDEN`。

### P7-4 后台配置和日志 API

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P7-4-1 | 新增 runtime config store | 已完成 | `runtime-config.json` 读写、脱敏、权限控制 |
| P7-4-2 | 新增配置 API | 已完成 | `GET/PUT /api/config` |
| P7-4-3 | 新增连接测试 API | 已完成 | `POST /api/config/test` |
| P7-4-4 | 新增请求日志 store | 已完成 | JSONL 追加、分页读取、保留策略 |
| P7-4-5 | 在 `/mcp` 和 tool 调用处采集日志 | 已完成 | tool、route、耗时、状态、错误码 |
| P7-4-6 | 新增日志查询 API | 已完成 | `GET /api/logs/requests` |

验收：

- 后台读取配置时敏感字段脱敏。
- 保存配置后可以重新测试禅道连接。
- 请求日志不包含密码、token、Authorization、Cookie。
- MCP tool 调用后能在日志页查询到摘要。

### P7-5 Naive UI 后台页面

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P7-5-1 | 初始化 `apps/admin-web` | 已完成 | Vue 3 + Vite + TypeScript + Naive UI |
| P7-5-2 | 后台登录页 | 已完成 | 密码/token 登录、session 状态 |
| P7-5-3 | 概览页 | 已完成 | MCP HTTP 状态、禅道连接、catalog、写开关 |
| P7-5-4 | 禅道配置页 | 已完成 | baseUrl、账号、密码/token、allowlist、附件目录 |
| P7-5-5 | 请求日志页 | 已完成 | `n-data-table`、过滤、分页、详情抽屉 |
| P7-5-6 | 构建和部署挂载 | 部分完成 | 可独立打包；挂载到 `/` 后续接入 |

验收：

- `pnpm build:admin-web` 通过。
- 后台页面不显示敏感字段明文。
- 配置保存、连接测试、日志查询可从页面完成。
- UI 使用 Naive UI 组件，保持后台管理工具风格。

### P7-6 Workspace 多应用整理

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P7-6-1 | 创建 `apps/mcp-stdio` | 未开始 | stdio app 独立 package |
| P7-6-2 | 创建 `apps/mcp-http` | 未开始 | http app 独立 package |
| P7-6-3 | 创建 `apps/admin-web` | 已完成 | 后台管理前端独立 package |
| P7-6-4 | 创建 `apps/debug-api` | 未开始 | debug api 独立 package |
| P7-6-5 | 评估是否拆 `packages/zentao-core` | 未开始 | 降低 `packages/mcp` 体积和职责混杂 |
| P7-6-6 | 迁移 root scripts | 部分完成 | 已补 `build:mcp-http`、`build:admin-web`、`dev:admin-web`；拆分 apps 后继续补齐 |

验收：

- 每个 app 可独立 `build`。
- Debug HTTP 和 MCP HTTP 不共享端口、不共享路由语义。
- Admin Web 可独立部署或由 MCP HTTP 挂载。
- Web 仍只依赖 Debug HTTP。

### P7-7 脚本和打包

建议 root scripts：

```json
{
  "build": "pnpm -r build",
  "build:stdio": "pnpm --filter zentao-bugfix-mcp build",
  "build:mcp-http": "pnpm --filter @zentao-bugfix/mcp-http build",
  "build:admin-web": "pnpm --filter @zentao-bugfix/admin-web build",
  "build:debug-api": "pnpm --filter @zentao-bugfix/debug-api build",
  "build:web": "pnpm --filter @zentao-bugfix/web build",
  "start:stdio": "pnpm --filter zentao-bugfix-mcp start",
  "start:mcp-http": "pnpm --filter @zentao-bugfix/mcp-http start",
  "start:debug-api": "pnpm --filter @zentao-bugfix/debug-api start",
  "dev:admin-web": "pnpm --filter @zentao-bugfix/admin-web dev",
  "dev:mcp-http": "pnpm --filter @zentao-bugfix/mcp-http dev",
  "dev:debug-api": "pnpm --filter @zentao-bugfix/debug-api dev",
  "dev:web": "pnpm --filter @zentao-bugfix/web dev"
}
```

兼容策略：

- 第一阶段保留现有 `start:mcp`、`start:http`，避免破坏已有使用方式。
- 新 app 稳定后，再把旧脚本标注为兼容入口。

### P7-8 测试计划

必须保留现有验证：

```bash
pnpm typecheck
pnpm test
pnpm test:mcp-smoke
pnpm build:mcp
pnpm build:web
pnpm test:e2e
```

新增验证：

```bash
pnpm test:mcp-http-smoke
pnpm build:mcp-http
pnpm build:admin-web
pnpm start:mcp-http
```

测试覆盖：

| 类型 | 覆盖内容 |
| --- | --- |
| 单测 | config 解析、config store、request log store、Origin allowlist、Bearer token、host 启动保护 |
| 集成测试 | `/mcp` initialize、listTools、callTool |
| 后台 API 测试 | 配置读取脱敏、保存、连接测试、日志查询 |
| 安全测试 | 401、403、413、404、写操作关闭、敏感字段不落日志 |
| 回归测试 | stdio smoke 不受影响，Debug HTTP `/api/rest/call` 不受影响 |
| Web e2e | Debug Web 仍调用 Debug HTTP；Admin Web 可登录、保存配置、查看日志 |

## 11. 验收标准

功能验收：

- 本地 stdio MCP 可用，tools 数量和行为不回退。
- 在线 Streamable HTTP MCP 可启动，默认 endpoint 为 `/mcp`。
- Streamable HTTP client 可完成 initialize、listTools、callTool。
- `zentao_search_api` 和 `zentao_call_api` 在 HTTP MCP 中可用。
- Debug HTTP 仍可独立启动，Vue 调试台不受影响。
- 后台管理可配置禅道地址、账号密码或 token，并可测试连接。
- 后台管理可查看 MCP 请求日志和 tool 调用摘要。

安全验收：

- 非 localhost 部署没有 auth token 时拒绝启动。
- `/mcp` 请求必须通过 Authorization 校验。
- 非允许 Origin 被拒绝。
- 写操作默认关闭，只有显式开启环境变量才允许真实写。
- 日志和错误响应不泄露 token、密码、Cookie。
- 配置 API 和日志 API 都必须鉴权。
- 配置文件和日志文件必须写入 `ZENTAO_DATA_DIR`，不得进入仓库。

部署验收：

- `mcp-stdio`、`mcp-http`、`debug-api`、`web` 可独立打包。
- `admin-web` 可独立打包，并可作为静态资源挂载到 `/`。
- 在线 MCP 可用 Node 进程、PM2 或容器启动。
- 反向代理部署时文档明确保留 `/mcp` 的 POST/GET 和 SSE 能力。
- 文档说明 Debug HTTP 不是 MCP 协议，不能作为远程 MCP endpoint 配给客户端。

## 12. 风险和处理

| 风险 | 影响 | 处理 |
| --- | --- | --- |
| 把 Debug HTTP 误当 MCP HTTP | 客户端无法按 MCP 协议连接 | 明确 `/mcp` 才是在线 MCP endpoint，`/api/*` 只调试 |
| 多应用重构过大 | 容易破坏已完成功能 | 先抽 factory 和新增 HTTP transport，再拆 apps |
| 在线写操作风险 | 可能误改禅道数据 | 在线默认只读，写操作必须显式开启并支持 dry-run |
| Origin/Auth 缺失 | 远程 MCP 暴露风险 | 启动保护、请求校验、测试覆盖 |
| Streamable HTTP session 复杂 | 部署和测试成本上升 | 初期使用 stateless，后续再评估 stateful session |
| 后台配置泄露 | 账号密码或 token 泄露 | API 脱敏、文件权限、可选加密、禁止写入仓库 |
| 请求日志过大 | 磁盘增长或查询变慢 | JSONL 按日切分、保留天数和最大容量限制 |

## 13. 推荐优先级

第一批必须做：

1. 抽 `createMcpServer()`。
2. 新增 `StreamableHTTPServerTransport` `/mcp` 入口。
3. 增加 Bearer token、Origin allowlist、host 启动保护。
4. 增加后台配置 API、连接测试和请求日志。
5. 初始化 `apps/admin-web`，使用 Vue 3 + Vite + Naive UI 实现基础后台页面。
6. 新增 MCP HTTP smoke test 和后台 API 测试。
7. 更新 README、DEVELOPMENT、TOOL_CONTRACT 和部署说明。

第二批再做：

1. 多 app 目录拆分和 `packages/zentao-core` 拆分。
2. Docker/PM2 部署文件。
3. 反向代理示例。
4. 更完整的后台用户体系、审计、告警。
5. stateful session、SSE 通知、长任务。

## 14. 当前任务状态

| 日期 | 进度 | 说明 |
| --- | --- | --- |
| 2026-05-19 | P7-0 至 P7-5 已完成 | 已实现在线 MCP HTTP、后台配置和请求日志 API、Naive UI 后台页面；多 app 深拆和部署文档待后续 |
