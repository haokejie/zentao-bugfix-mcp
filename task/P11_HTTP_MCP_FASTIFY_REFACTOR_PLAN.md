# P11 HTTP MCP Fastify 重构计划

> 文档状态：已完成。
>
> 本文用于规划 `apps/mcp-http` 从原生 `node:http` request handler 重构为 Fastify 应用。目标是改善路由组织、错误处理、CORS、静态资源、日志和后续扩展能力。重构不背历史包袱，只保持外部访问契约和部署入口稳定，内部文件、导出、测试结构可以按最优分层重新设计。

## 1. 背景

当前 `apps/mcp-http/src/mcp-http-server.ts` 使用原生 `node:http` 实现以下能力：

- `/mcp`：Streamable HTTP MCP endpoint。
- `/`：Admin Web 静态页面。
- `/api/*`：后台登录、配置、连接测试和请求日志 API。
- `/files/download`：HTTP MCP 附件短期 URL 流式代理下载。
- `/healthz`：健康检查。

这个实现早期足够轻量，但随着后台管理、请求日志、CORS、鉴权、静态资源、文件代理和容器部署能力增加，单文件中包含了较多路由分支和异常兜底逻辑。后续继续扩展后台管理、审计、限流、反向代理配置或多环境部署时，原生 `http` 会让职责边界变得不够清晰。

## 2. 设计结论

采用 Fastify 重构 `apps/mcp-http` 是合理的。

| 选项 | 结论 | 原因 |
| --- | --- | --- |
| 继续原生 `node:http` | 不推荐长期维持 | 依赖少，但路由、错误处理、CORS、静态资源和日志会继续堆在一个 handler 内 |
| Fastify | 推荐 | 适合 Node 部署型 API 服务，支持插件、hook、schema、Pino 日志、静态文件、CORS 和清晰路由拆分 |
| Hono | 可选 | 轻量且贴近 Web Standards，但本项目是 Node 容器服务，Fastify 在部署型后端能力上更完整 |
| Express 5 | 不优先 | 成熟但 TypeScript、schema 和生命周期约束不如 Fastify 清晰 |
| Koa | 不优先 | 轻量 middleware 体验好，但需要自行补齐更多工程能力 |
| NestJS | 不采用 | 当前体量不需要重框架和模块系统 |

本阶段采用“干净重构”原则：

- 只保留外部契约：HTTP 路径、环境变量、Docker 发布命令、MCP tool 行为和后台页面入口。
- 不保留内部历史兼容：不要求继续保留 `mcp-http-server.ts`、旧导出函数或旧测试文件路径。
- 不做半迁移兼容层：完成后应删除原单文件实现，避免新旧两套入口并存。
- 优先让代码可读、模块职责清晰、测试边界明确，而不是减少短期 diff。

## 3. 目标

- 将 HTTP MCP 服务重构为 Fastify 应用。
- 保持现有外部访问契约不变：
  - `POST/GET/DELETE /mcp`
  - `GET /`
  - `GET/POST/PUT/DELETE /api/*`
  - `GET /files/download`
  - `GET /healthz`
- 保持 `stdio MCP`、`debug-api`、`admin-web` 和 `zentao-core` 的职责不变。
- 保持 HTTP MCP Docker 镜像发布方式不变。
- 把 MCP transport、后台 API、文件下载、静态页面、健康检查拆成独立 route/plugin/service 文件。
- 统一错误处理和错误码映射，避免重复写响应、半响应挂起和状态码误判。
- 为后续后台管理增强、请求日志筛选、审计、限流、反向代理和公网安全策略留下清晰扩展点。
- 删除原 `mcp-http-server.ts` 单文件实现，不维护内部兼容导出。

## 4. 非目标

- 不修改禅道服务源码。
- 不改变 REST v1 catalog 生成逻辑。
- 不新增每个 REST route 对应的独立 MCP tool。
- 不改变 `zentao_download_file` 在 HTTP MCP 下返回短期 `downloadUrl` 的语义。
- 不把 Debug API 合入 HTTP MCP 生产容器。
- 不在本阶段引入多租户、用户体系、数据库或复杂权限模型。
- 不改变 Docker 镜像名、端口、数据目录和发布命令。
- 不保留旧内部 API、旧文件名或旧测试文件路径作为兼容目标。

## 5. 目标目录

```text
apps/mcp-http/
  src/
    main.ts                     # 进程入口，只负责读取配置并启动服务
    app.ts                      # 创建 Fastify app，注册插件、路由和错误处理
    container.ts                # 组装 runtime、configStore、logStore、downloadTickets 等依赖
    types.ts                    # HTTP MCP app 内部共享类型
    config/
      http-config.ts            # HTTP MCP runtime 配置读取
      startup-safety.ts         # 非 localhost 启动安全检查
    http/
      auth.ts                   # AdminAuth、MCP bearer auth
      cors.ts                   # Origin 判定和 CORS header 策略
      errors.ts                 # statusForError、统一 error payload
      request-context.ts        # clientIp、publicBaseUrl、AsyncLocalStorage context
      response.ts               # hijack/raw response 安全写入辅助
    services/
      download-ticket-store.ts  # FileDownloadTicketStore、下载票据
      admin-web-resolver.ts     # Admin Web dist 路径解析
    routes/
      mcp.ts                    # /mcp，接入 StreamableHTTPServerTransport
      admin-api.ts              # /api/login、/api/config、/api/logs/*
      files.ts                  # /files/download
      health.ts                 # /healthz
      admin-web.ts              # / 静态资源与 SPA fallback
    test/
      app.test.ts
      mcp-route.test.ts
      admin-api-route.test.ts
      files-route.test.ts
      cors.test.ts
```

说明：

- `main.ts` 是唯一运行入口，`bin/zentao-bugfix-mcp-http.js` 指向编译后的 `main.js`。
- `app.ts` 负责组合 route/plugin，不直接承载业务细节。
- `container.ts` 负责创建依赖对象，避免各 route 自行 new runtime、logStore 或 ticket store。
- `routes/mcp.ts` 必须使用 `reply.hijack()` 接管响应，然后调用 MCP SDK 的 `transport.handleRequest(request.raw, reply.raw, parsedBody)`。
- `routes/files.ts` 处理流式下载时也应直接使用 `reply.raw` 或 Fastify stream 响应，避免把附件读入内存。
- `mcp-http-server.ts` 旧文件在重构完成后删除，测试和脚本同步指向新入口。
- `packages/zentao-core` 继续承载禅道客户端、runtime、配置存储、请求日志存储和业务服务。
- `packages/mcp-tools` 继续承载 MCP tool 定义和 tool handler，不依赖 Fastify。

## 6. 模块职责

| 模块 | 职责 | 不允许做的事 |
| --- | --- | --- |
| `main.ts` | 进程启动、监听端口、处理启动失败 | 不注册具体业务路由 |
| `app.ts` | 创建 Fastify app，注册插件和路由，导出可测试 app factory | 不写禅道业务逻辑 |
| `container.ts` | 组装 runtime、配置存储、日志存储、下载票据和后台认证 | 不处理 HTTP 路由分支 |
| `config/*` | 读取 env、校验 host/auth 安全条件 | 不读取或修改禅道源码 |
| `http/cors.ts` | 实现本地 Origin、显式白名单和 `*` 通配放行 | 不绕过 MCP bearer 和后台登录 |
| `http/errors.ts` | 统一非 hijack 路由的错误响应 | 不接管 MCP SDK 已经写出的响应 |
| `http/response.ts` | 封装 raw response 安全写入、headersSent/writableEnded 处理 | 不包含业务错误码定义 |
| `routes/mcp.ts` | 创建 MCP transport，记录 MCP tool 调用，处理 Streamable HTTP | 不把 Debug REST API 暴露到 `/mcp` 外 |
| `routes/admin-api.ts` | 后台登录、配置读写、连接测试、请求日志查询和清理 | 不返回明文密码或 token |
| `routes/files.ts` | 校验一次性短期 token，实时从禅道 stream 附件给客户端 | 不默认落盘到容器 |
| `routes/admin-web.ts` | 挂载 Admin Web 静态资源和 SPA fallback | 不兼容旧 `/admin` 路径 |
| `routes/health.ts` | 输出健康状态和基础 runtime 信息 | 不泄露敏感配置 |

## 7. 关键实现规范

### 7.1 MCP route

Fastify 路由示意：

```ts
app.all(serverConfig.path, async (request, reply) => {
  assertMcpAuth(request.raw, serverConfig)
  reply.hijack()
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  })
  await mcpServer.connect(transport)
  await transport.handleRequest(request.raw, reply.raw, request.body)
  await transport.close()
})
```

约束：

- 使用 `reply.hijack()` 后，Fastify 不再自动写响应。
- `reply.raw.headersSent` 和 `reply.raw.writableEnded` 仍需要防御式处理。
- MCP SDK 已写出响应后，不能再走 Fastify 的 `setErrorHandler` 写 JSON。
- `GET /mcp` 和 `DELETE /mcp` 要保持 Streamable HTTP 协议行为。
- 仍采用 stateless transport，除非后续单独评估 stateful session。

### 7.2 CORS 和 Origin

- 本地 Origin 默认放行：`localhost`、`127.0.0.1`、`[::1]`。
- `ZENTAO_MCP_ALLOWED_ORIGINS=*` 时允许任意浏览器 Origin。
- `*` 模式下响应头应回显请求 Origin，而不是固定返回 `Access-Control-Allow-Origin: *`，以适配带鉴权请求。
- 非浏览器请求没有 `Origin` 时不拦截。
- CORS 放行不等于鉴权放行，`/mcp` bearer token 和后台登录仍必须生效。

### 7.3 错误处理

- 非 hijack 路由统一走 Fastify `setErrorHandler`。
- MCP route 和文件下载 route 在响应已接管后，必须自行处理：
  - `writableEnded=true`：只记录日志。
  - `headersSent=true && writableEnded=false`：记录日志并 `destroy()`。
  - 尚未写响应：返回统一 JSON 错误。
- 保持现有错误码到 HTTP status 的映射，包括：
  - `FILE_DOWNLOAD_TOKEN_MISSING`
  - `FILE_DOWNLOAD_TOKEN_INVALID`
  - `FILE_DOWNLOAD_TOKEN_EXPIRED`
  - `HTTP_ORIGIN_FORBIDDEN`
  - `MCP_HTTP_UNAUTHORIZED`
  - `ADMIN_UNAUTHORIZED`

### 7.4 日志

- 保留现有 `RequestLogStore` 数据结构和存储路径。
- Admin API、文件下载、MCP tool call 继续写入请求日志。
- Fastify 自带 Pino 日志只用于服务进程日志，不替代业务请求日志。
- 日志时间格式继续保持后台页面当前的 `YYYY-MM-DD HH:mm:ss` 展示要求。

### 7.5 静态资源

- Admin Web 继续挂载到根路径 `/`。
- 不恢复 `/admin` 或 `/admin/` 兼容。
- `/mcp`、`/api/*`、`/files/*`、`/healthz` 必须优先于 SPA fallback。
- 静态资源保持 hash 文件长缓存，`index.html` 使用 `no-cache`。

## 8. 依赖规划

建议新增到 `apps/mcp-http/package.json`：

```json
{
  "dependencies": {
    "fastify": "^5",
    "@fastify/cors": "^11",
    "@fastify/static": "^8"
  }
}
```

是否引入其他插件：

| 插件 | 是否需要 | 说明 |
| --- | --- | --- |
| `@fastify/cors` | 需要 | 简化 CORS headers，但 Origin 规则仍用项目自定义函数 |
| `@fastify/static` | 需要 | 挂载 Admin Web 静态资源 |
| `@fastify/rate-limit` | 暂不引入 | 公网化或登录暴露后再规划 |
| `@fastify/sensible` | 暂不引入 | 当前已有 `ToolError` 和 `fail` envelope |
| `@fastify/multipart` | 不需要 | 当前没有上传入口 |

## 9. 开发阶段和进度

| 阶段 | 任务 | 状态 | 验收 |
| --- | --- | --- | --- |
| P11-0 | 方案设计 | 已完成 | 本文档创建，任务索引更新 |
| P11-1 | 依赖和基础 app | 已完成 | `apps/mcp-http` 已创建 Fastify app，`/healthz` 返回正常，`bin` 指向新入口 |
| P11-2 | 配置、鉴权、CORS 插件 | 已完成 | 本地 Origin、显式 Origin、`*` 通配、非 localhost 启动保护测试通过 |
| P11-3 | Admin API route 迁移 | 已完成 | 登录、session、配置读写、连接测试、日志查询行为不变 |
| P11-4 | Admin Web 静态 route 迁移 | 已完成 | `/` 可加载后台，`/admin` 继续 404 |
| P11-5 | 文件下载 route 迁移 | 已完成 | signed URL、一次性 token、过期 token、stream 下载行为不变 |
| P11-6 | MCP route 迁移 | 已完成 | Streamable HTTP initialize、listTools、callTool、auth 和错误态通过 |
| P11-7 | 删除旧单文件实现 | 已完成 | 已移除 `mcp-http-server.ts`，测试和脚本不再引用旧入口 |
| P11-8 | 测试拆分和补充 | 已完成 | 单测已迁移到 `src/test/app.test.ts`，覆盖 MCP、Admin API、CORS、静态页面和文件下载 |
| P11-9 | Docker 和 smoke 回归 | 已完成 | `pnpm docker:pack:mcp-http:x86`、容器启动和 MCP smoke 通过 |
| P11-10 | 文档同步 | 已完成 | `docs/DEVELOPMENT.md`、`docs/DEPLOYMENT.md` 已更新 Fastify 说明 |

## 10. 测试计划

自动化：

```bash
pnpm --filter @zentao-bugfix/mcp-http typecheck
pnpm vitest run apps/mcp-http/src
pnpm test:mcp-http-smoke
pnpm build:mcp-http
pnpm build:admin-web
pnpm docker:pack:mcp-http:x86
```

新增或调整测试：

| 测试项 | 覆盖内容 |
| --- | --- |
| CORS plugin | 本地 Origin、显式 Origin、`*` 通配、非法 Origin |
| Auth plugin | `/mcp` bearer token、后台登录 session、未授权错误码 |
| Admin API | 配置脱敏、保存后 reload、连接测试、日志查询和清理 |
| Static route | `/`、静态资源、SPA fallback、`/admin` 404 |
| File route | 缺 token、非法 token、过期 token、一次性 token、stream 响应 |
| MCP route | initialize、listTools、callTool、非 tools/call 日志、认证失败 |
| Error handling | headers 已写后不二次写响应，headers 已发但未结束时 destroy |
| Docker smoke | 容器健康检查、后台页面、MCP endpoint、数据目录权限 |

真实联调：

- 真实联调地址、账号、密码见仓库根目录 `SENSITIVE.local.md`；该文件不提交。
- 启用 `ZENTAO_ALLOW_ALL_REST_WRITE=true` 时，仅使用 `[MCP-E2E]` 前缀创建临时测试对象。
- 不修改禅道服务源码。
- 文件下载通过 HTTP MCP 返回的短期 `downloadUrl` 在客户端侧拉取验证。

## 11. 验收标准

功能验收：

- HTTP MCP 服务启动命令不变。
- Docker 镜像发布命令不变。
- `/mcp` MCP tools 仍返回当前 7 个工具。
- `zentao_search_api` 和 `zentao_call_api` 可通过 HTTP MCP 调用。
- 后台登录、配置、连接测试、请求日志页面可正常使用。
- `/files/download?token=...` 可流式返回附件，不返回容器本地路径。
- `/admin` 不做兼容，继续返回 404。

安全验收：

- 非 localhost host 启动时仍要求 `ZENTAO_MCP_HTTP_AUTH_TOKEN`。
- 非 localhost host 启动时仍要求后台认证配置。
- `ZENTAO_MCP_ALLOWED_ORIGINS=*` 只放行 Origin，不绕过认证。
- 响应和日志不泄露禅道密码、token、后台 session token。
- Docker 镜像不包含 `.env`、运行日志、测试账号配置和 `task/` 文档。

工程验收：

- Fastify route/http/service 职责清晰，`app.ts` 不堆业务逻辑。
- `main.ts`、`app.ts`、`container.ts`、`routes/*`、`http/*`、`services/*` 分层明确。
- 原 `mcp-http-server.ts` 单文件实现已删除，不保留内部兼容层。
- 所有新增依赖只进入 `apps/mcp-http`，不污染 `packages/zentao-core` 和 `packages/mcp-tools`。
- 自动化测试和 Docker smoke 通过。

## 12. 风险和处理

| 风险 | 影响 | 处理 |
| --- | --- | --- |
| `reply.hijack()` 后错误不能走 Fastify 默认 error handler | MCP 响应重复写、连接挂起 | MCP route 自行处理 raw response 状态 |
| Fastify body parser 与 MCP SDK JSON-RPC 错误格式不一致 | 客户端错误提示变化 | `/mcp` route 保持独立解析和错误 envelope，必要时禁用默认 parser |
| Fastify CJS 依赖在 ESM bundle 中动态 require Node 内置模块 | Docker runtime 只复制 `dist` 时容器启动失败，报 `Dynamic require of "events" is not supported` | `tsup` 将 Fastify 相关依赖加入 `noExternal`，并通过 ESM banner 注入 `createRequire(import.meta.url)` |
| 静态资源 fallback 抢占 `/mcp` 或 `/api/*` | MCP 或后台 API 不可用 | route 注册顺序和路径排除测试覆盖 |
| 文件下载 stream 被错误缓存或读入内存 | 大附件性能和安全问题 | 使用 stream 响应，设置 `private, no-store` |
| Fastify 插件引入导致 Docker 体积增加 | 镜像变大 | 只引入必要插件，发布后检查镜像内容 |
| 测试只覆盖 happy path | 部署后错误态回归 | 增加 401、403、404、413、headersSent、token 过期等错误态测试 |
| 干净重构 diff 较大 | 短期审查成本增加 | 按 route/service 分阶段提交，阶段完成后立即跑对应测试 |

## 13. 执行顺序建议

1. 新增 Fastify 依赖，创建 `main.ts`、`app.ts`、`container.ts` 和基础类型。
2. 抽出 `config/*`、`http/auth.ts`、`http/cors.ts`、`http/errors.ts`、`http/response.ts`。
3. 迁移 `/healthz`，确认 app factory 和启动入口可测试。
4. 迁移 Admin API，保持接口返回结构不变。
5. 迁移 Admin Web 静态资源，验证 `/` 和 `/admin`。
6. 迁移文件下载，重点验证 stream、token 和日志。
7. 最后迁移 `/mcp`，重点验证 `reply.hijack()` 和 MCP SDK 生命周期。
8. 删除旧 `mcp-http-server.ts` 单文件实现，同步 bin、测试、导出和构建入口。
9. 拆分测试并跑完整验证。
10. 重建 Docker x86 镜像并在工具测试服务器回归。
11. 更新 `docs/DEVELOPMENT.md`、`docs/DEPLOYMENT.md` 和部署记录。

## 14. 当前记录

| 日期 | 进度 | 说明 |
| --- | --- | --- |
| 2026-05-20 | 方案创建 | 确认 Fastify 适合作为 HTTP MCP 后续服务框架，创建 P11 重构任务 |
| 2026-05-20 | 方案修订 | 明确不保留历史兼容层，采用干净重构和模块化分层设计 |
| 2026-05-20 | 实现完成 | 已完成 Fastify 分层重构，删除旧单文件实现，完成自动化测试、构建、x86 镜像打包和容器 smoke |

## 15. 验收记录

- `pnpm --filter @zentao-bugfix/mcp-http typecheck`：通过。
- `pnpm vitest run apps/mcp-http/src`：通过，1 个测试文件、8 个用例。
- `pnpm typecheck`：通过。
- `pnpm test`：通过，4 个测试文件、20 个用例。
- `pnpm build`：通过。
- `node apps/mcp-http/dist/main.js` 本地启动后 `/healthz`：通过。
- `ZENTAO_MCP_HTTP_URL=http://127.0.0.1:43330/mcp ZENTAO_MCP_HTTP_AUTH_TOKEN=local-dev-token pnpm --filter @zentao-bugfix/mcp-http smoke`：通过，返回 7 个 MCP tools。
- `pnpm docker:pack:mcp-http:x86`：通过，导出 `dist-docker/zentao-mcp-http-0.1.0-amd64.tar`。
- `docker load` + `docker run --platform linux/amd64` + `/healthz`：通过。
- 容器内 HTTP MCP smoke：通过，返回 7 个 MCP tools。
