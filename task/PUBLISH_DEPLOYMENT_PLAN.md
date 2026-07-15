# P8 发布与部署架构任务

> 文档状态：当前有效，已完成归档。
>
> 本文是当前多应用拆分和两种发布方式的主要任务记录。后续如发布命令、容器路径、npm 包名或后台部署方式变化，应同步更新本文和 `docs/DEPLOYMENT.md`。HTTP MCP 附件下载的最新修订见 [HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md](HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md)。

## 1. 任务目标

在现有 workspace 基础上，把项目从“一个旧聚合包同时承担 stdio、HTTP、Debug、后台 API”演进为多应用架构：

- `stdio MCP`：作为 npm 包发布，面向本地 AI 客户端。
- `HTTP MCP`：作为容器镜像发布，面向在线 MCP 客户端和内网部署。
- `admin-web`：作为在线 MCP 的后台管理页面，可被 HTTP MCP 容器挂载到 `/`。
- `debug-api` 和 `web`：保留为开发调试能力，默认不作为正式发布物。
- 所有应用共享同一套禅道核心能力、REST v1 catalog、MCP tools 和安全策略。

本任务不修改禅道服务源码。禅道源码 `<zentao-source-root>` 只作为只读分析依据，本机真实路径见已忽略的 `.codex/project-conventions.md`。

## 2. 关键结论

当前发布场景需要调整，推荐拆成“应用入口 + 共享包”的结构。

| 问题 | 结论 |
| --- | --- |
| `stdio MCP` 和 `HTTP MCP` 是否应该拆成独立应用 | 应该拆。二者 transport、启动方式、日志边界、安全策略和发布方式不同，放在同一个包里会让部署和依赖变得混乱。 |
| 是否需要共享核心 | 必须共享。禅道配置、登录、REST v1 catalog、字段归一化、请求封装、写入开关、dry-run、错误码不能复制多份。 |
| `Debug HTTP` 是否等同于 `HTTP MCP` | 不等同。Debug HTTP 是本地调试 API；HTTP MCP 是标准 MCP transport。二者应拆成不同应用。 |
| `admin-web` 如何发布 | 第一版推荐内置到 HTTP MCP 容器，挂载到 `/`；也允许后续单独静态部署。 |
| stdio 发布方式 | npm 包发布，保留 CLI 能力，适配 Codex、Cursor、Claude Code 等本地客户端。 |
| HTTP 发布方式 | 容器镜像发布，暴露 `/mcp`、`/`、`/api/*`、`/healthz`。 |
| 难度判断 | 中等偏高。主要难点不是代码量，而是包边界、配置来源、安全默认值、打包产物和验收矩阵。 |

## 3. 当前状态

| 模块 | 当前状态 | 说明 |
| --- | --- | --- |
| REST v1 catalog | 已完成 | 从禅道 `config/apiv1.php` 生成，142 routes，135 implemented，7 missing |
| MCP stdio | 已完成 MVP | 当前在 `apps/mcp-stdio/src/main.ts` 启动 |
| MCP HTTP | 已完成 MVP | 当前在 `apps/mcp-http/src/main.ts` 启动，内部使用 Fastify 分层路由 |
| Debug HTTP | 已完成 MVP | 当前在 `apps/debug-api/src/debug-server.ts` 启动 |
| Debug Web | 已完成 MVP | `apps/web`，REST Explorer 和 Bug 调试面板 |
| Admin Web | 已完成 MVP | `apps/admin-web`，Naive UI 管理页面 |
| 共享核心拆包 | 已完成 | 已拆为 `packages/zentao-core` 和 `packages/mcp-tools` |
| npm 发布结构 | 已完成 | `apps/mcp-stdio` 保留 `zentao-bugfix-mcp` npm 包和 `zentao-bugfix-mcp` bin |
| Docker 发布结构 | 已完成 | `deploy/mcp-http/Dockerfile`、compose 示例、健康检查和 `/data` 数据卷已落地 |

## 4. 目标架构

```text
zentao-bugfix-mcp/
├── apps/
│   ├── mcp-stdio/
│   │   ├── src/main.ts
│   │   ├── bin/zentao-bugfix-mcp.js
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── tsup.config.ts
│   ├── mcp-http/
│   │   ├── src/main.ts
│   │   ├── src/http-server.ts
│   │   ├── src/admin-api.ts
│   │   ├── src/static-admin.ts
│   │   ├── src/security.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── tsup.config.ts
│   ├── debug-api/
│   │   ├── src/main.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── tsup.config.ts
│   ├── web/
│   │   └── ...
│   └── admin-web/
│       └── ...
├── packages/
│   ├── zentao-core/
│   │   ├── src/config/
│   │   ├── src/catalog/
│   │   ├── src/client/
│   │   ├── src/services/
│   │   ├── src/security/
│   │   ├── src/storage/
│   │   ├── src/result/
│   │   ├── data/zentao-api-v1-catalog.json
│   │   └── scripts/extract-zentao-api-v1.mjs
│   ├── mcp-tools/
│   │   ├── src/create-mcp-server.ts
│   │   ├── src/register-tools.ts
│   │   ├── src/tool-schemas.ts
│   │   └── src/tool-results.ts
│   └── shared/
│       └── src/
├── deploy/
│   ├── mcp-http/Dockerfile
│   ├── mcp-http/docker-compose.example.yml
│   └── mcp-http/README.md
├── docs/
├── task/
├── package.json
└── pnpm-workspace.yaml
```

## 5. 应用与包职责

| 名称 | 类型 | 职责 | 发布方式 |
| --- | --- | --- | --- |
| `apps/mcp-stdio` | 应用 | 启动 stdio MCP，只负责 CLI、stdio transport、stderr 日志 | npm |
| `apps/mcp-http` | 应用 | 启动 Streamable HTTP MCP、后台 API、后台静态页面、健康检查 | Docker |
| `apps/debug-api` | 应用 | 提供 `/api/*` 本地调试接口，供 REST Explorer 和 curl/Postman 使用 | 默认不发布 |
| `apps/web` | 前端应用 | 本地 REST Explorer 和 Bug 调试控制台 | 默认不发布 |
| `apps/admin-web` | 前端应用 | 在线后台管理，配置禅道账号、写入开关、请求日志 | 随 Docker 镜像内置或单独静态部署 |
| `apps/zentao-fix-bug` | Skill 应用 | Codex skill 和 MCP workflow guide Markdown 源文件 | 可选安装；生成数据随 core 打包 |
| `packages/zentao-core` | 共享包 | 禅道配置、认证、REST v1 catalog、HTTP client、service、normalizer、错误 envelope、请求日志存储 | 内部依赖，可随 npm/container 打包 |
| `packages/mcp-tools` | 共享包 | MCP server factory、tool 注册、tool schema、tool 到 service 的映射 | 内部依赖，可随 npm/container 打包 |
| `packages/shared` | 共享包 | 前后端共享类型、常量和契约 | 内部依赖 |

职责约束：

- 应用入口只能组合 transport、HTTP server、静态文件和配置，不写禅道业务逻辑。
- `zentao-core` 不依赖 MCP SDK，不依赖 Vue，不读取浏览器环境。
- `mcp-tools` 不直接读写文件、不直接读环境变量，依赖注入 `ZentaoService` 和 runtime config。
- `admin-web` 不保存禅道明文密码到浏览器，不直接请求禅道服务。
- `debug-api` 不作为公网服务，不混入 `/mcp` 标准协议 endpoint。

## 6. 发布形态设计

### 6.1 stdio npm 包

stdio npm 包使用非 scoped 包名 `zentao-bugfix-mcp`，命令同名为 `zentao-bugfix-mcp`；物理目录为 `apps/mcp-stdio`。

发布内容：

| 内容 | 要求 |
| --- | --- |
| CLI bin | `zentao-bugfix-mcp`，只启动 stdio MCP |
| runtime dist | 只包含 stdio 入口、`mcp-tools`、`zentao-core` 和 catalog |
| catalog | `data/zentao-api-v1-catalog.json` 必须随包发布 |
| docs | README、工具列表、配置说明、dry-run 和写入开关说明 |
| 排除内容 | 不包含 `admin-web/dist`、Dockerfile、Debug Web、测试账号、运行日志 |

npm 包规范：

- `stdout` 只能输出 MCP JSON-RPC，不允许普通日志污染协议。
- 普通日志写 `stderr`。
- `prepack` 或 `prepublishOnly` 必须执行 `pnpm build:stdio` 和 smoke。
- `files` 白名单发布，避免把 `.env`、日志、测试数据和后台构建产物打进 npm。
- `engines.node` 保持 `>=20.0.0`。
- 环境变量仍作为本地配置主入口。

### 6.2 HTTP MCP 容器

容器镜像只发布在线服务，不发布 Debug Web。

运行端口和路径：

| Path | 说明 |
| --- | --- |
| `GET /healthz` | 容器健康检查，不访问禅道写接口 |
| `POST /mcp` | MCP JSON-RPC 请求入口 |
| `GET /mcp` | Streamable HTTP/SSE 能力，按 SDK 支持情况实现 |
| `GET /` | 后台管理页面 |
| `/assets/*` | 后台静态资源 |
| `/api/config` | 后台配置 API |
| `/api/logs` | 请求日志 API |

容器运行规范：

- 默认监听 `0.0.0.0:4333`。
- 使用非 root 用户运行。
- 数据目录挂载到 `/data`，映射 `ZENTAO_DATA_DIR=/data`。
- 镜像中不内置禅道账号、密码、token、请求日志和本地测试配置。
- 默认 `ZENTAO_ALLOW_ALL_REST_WRITE=false`。
- 需要真实写入时显式传入 `ZENTAO_ALLOW_ALL_REST_WRITE=true`。
- `/mcp` 必须开启 Bearer token 或等价认证。
- `/api/*` 必须开启后台认证。
- `/` 可以在内网展示登录页，但不能绕过 API 鉴权。

推荐容器环境变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `ZENTAO_MCP_HTTP_HOST` | `0.0.0.0` | 容器内监听地址 |
| `ZENTAO_MCP_HTTP_PORT` | `4333` | 容器内监听端口 |
| `ZENTAO_DATA_DIR` | `/data` | 配置和日志目录 |
| `ZENTAO_BASE_URL` | 空 | 禅道地址 |
| `ZENTAO_ACCOUNT` | 空 | 禅道账号 |
| `ZENTAO_PASSWORD` | 空 | 禅道密码 |
| `ZENTAO_TOKEN` | 空 | 禅道 token，优先级高于账号密码 |
| `ZENTAO_ALLOW_ALL_REST_WRITE` | `false` | 是否允许真实 POST/PUT/DELETE |
| `ZENTAO_MCP_HTTP_AUTH_TOKEN` | 空 | MCP HTTP Bearer token |
| `ZENTAO_ADMIN_PASSWORD` | 空 | 后台登录密码 |
| `ZENTAO_CONFIG_SECRET` | 空 | 配置文件加密密钥 |
| `ZENTAO_MCP_ALLOWED_ORIGINS` | 空 | Origin allowlist |
| `ZENTAO_MCP_TRUST_PROXY` | `false` | 是否信任反向代理 IP 头 |

### 6.3 Debug 应用发布边界

`debug-api` 和 `web` 只服务开发阶段：

- 允许本地启动 `pnpm dev:http` 和 `pnpm dev:web`。
- 默认监听 `127.0.0.1`。
- 不打进 HTTP MCP 容器。
- 如果未来需要内部调试镜像，必须单独命名，例如 `zentao-bugfix-debug:<version>`，不能和生产 HTTP MCP 镜像混用。

## 7. 构建与脚本规范

目标根脚本：

```json
{
  "build": "pnpm -r build",
  "build:core": "pnpm --filter @zentao-bugfix/zentao-core build",
  "build:mcp-tools": "pnpm --filter @zentao-bugfix/mcp-tools build",
  "build:stdio": "pnpm --filter zentao-bugfix-mcp build",
  "build:mcp-http": "pnpm --filter @zentao-bugfix/mcp-http build",
  "build:admin-web": "pnpm --filter @zentao-bugfix/admin-web build",
  "dev:stdio": "pnpm --filter zentao-bugfix-mcp dev",
  "dev:mcp-http": "pnpm --filter @zentao-bugfix/mcp-http dev",
  "dev:debug-api": "pnpm --filter @zentao-bugfix/debug-api dev",
  "dev:web": "pnpm --filter @zentao-bugfix/web dev",
  "dev:admin-web": "pnpm --filter @zentao-bugfix/admin-web dev",
  "pack:stdio": "pnpm --filter zentao-bugfix-mcp pack --pack-destination release",
  "publish:stdio": "pnpm --filter zentao-bugfix-mcp publish",
  "docker:build:mcp-http": "docker build -f deploy/mcp-http/Dockerfile -t zentao-mcp-http:local .",
  "docker:pack:mcp-http:x86": "scripts/build-mcp-http-image.sh",
  "docker:load:mcp-http:x86": "scripts/build-mcp-http-image.sh load",
  "docker:run:mcp-http": "docker run --rm -p 4333:4333 -v zentao-mcp-data:/data zentao-mcp-http:local"
}
```

脚本约束：

- `build:stdio` 不能依赖 `admin-web`。
- `build:mcp-http` 可以依赖 `admin-web` 构建产物，但必须在 Dockerfile 中明确 copy。
- `test:mcp-smoke` 只测 stdio。
- `test:mcp-http-smoke` 只测 HTTP MCP。
- `test:e2e` 可以覆盖 `web` 和 `admin-web`，但需要区分 dev URL。

## 8. Dockerfile 设计

推荐多阶段构建：

```text
阶段 deps:
  - 安装 pnpm
  - 只安装 workspace 依赖

阶段 build:
  - 构建 packages/zentao-core
  - 构建 packages/mcp-tools
  - 构建 apps/mcp-http
  - 构建 apps/admin-web

阶段 runtime:
  - 使用 node:20-slim 或更小 runtime
  - 创建非 root 用户
  - copy mcp-http dist、必要 node_modules、catalog、admin-web/dist
  - 设置 WORKDIR /app
  - 设置 ENV ZENTAO_DATA_DIR=/data
  - VOLUME /data
  - EXPOSE 4333
  - HEALTHCHECK GET /healthz
  - CMD node dist/main.js
```

验收要求：

- 镜像里不能存在 `.env`、测试账号密码、`task/`、`docs/`、Playwright 缓存。
- 容器启动后没有数据卷也能运行，但保存配置和日志时必须提示或创建 `/data`。
- `docker run` 示例必须包含最小必需环境变量。

## 9. 后台管理部署规范

第一版采用“HTTP MCP 容器内置后台页面”：

```text
GET /              -> apps/admin-web/dist/index.html
GET /assets/*      -> apps/admin-web/dist/assets/*
GET /api/config    -> apps/mcp-http admin API
GET /api/logs      -> apps/mcp-http admin API
POST /mcp                -> MCP transport
```

前端构建规范：

- `apps/admin-web` 的 Vite `base` 应支持 `/`。
- API base 使用相对路径 `/api`。
- 不把禅道账号密码写入 localStorage。
- 登录态优先使用 httpOnly cookie；MVP 如使用 token，也必须限制为后台 token，不复用禅道密码。

## 10. 开发进度

| ID | 阶段 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P8-0 | 发布架构规划 | 已完成 | 本文档、任务索引、发布边界确认 |
| P8-1 | 拆 `packages/zentao-core` | 已完成 | 配置、client、service、catalog、storage、result 迁移 |
| P8-2 | 拆 `packages/mcp-tools` | 已完成 | MCP server factory、tool schema、tool 注册迁移 |
| P8-3 | 新建 `apps/mcp-stdio` | 已完成 | stdio CLI、npm package、stdio smoke |
| P8-4 | 新建 `apps/mcp-http` | 已完成 | `/mcp`、`/healthz`、`/api/*`、静态挂载 |
| P8-5 | 新建 `apps/debug-api` | 已完成 | 从当前 Debug HTTP 中拆出本地调试服务 |
| P8-6 | 整理 `apps/admin-web` 发布路径 | 已完成 | `/` base、相对 API、容器静态资源 |
| P8-7 | 容器化 | 已完成 | Dockerfile、compose 示例、healthcheck、数据卷 |
| P8-8 | npm 发布规范 | 已完成 | package files、bin、prepack、README、smoke |
| P8-9 | 测试与验收 | 已完成 | 自动化测试、Docker smoke、npm pack smoke、浏览器检查 |
| P8-10 | 文档收口 | 已完成 | 已新增并整理 `docs/DEPLOYMENT.md`；独立 `docs/NPM.md`、`docs/HTTP_MCP.md` 当前不需要，保留为未来发布复杂化时再拆 |

## 11. 详细任务拆分

### P8-1 `packages/zentao-core`

目标：把所有禅道业务逻辑从旧聚合包中抽出，形成 transport 无关核心包。

范围：

- 迁移配置读取和配置合并。
- 迁移 `ZentaoClient`、登录、token、请求封装。
- 迁移 REST v1 catalog 查询和调用。
- 迁移 Bug 场景 service。
- 迁移请求日志 store 和配置 store。
- 迁移 `ToolEnvelope`、错误码和脱敏工具。

验收：

- `zentao-core` 不依赖 `@modelcontextprotocol/sdk`。
- stdio、HTTP、Debug 都通过同一个 core 包访问禅道。
- catalog 单测仍验证 142/135/7。

### P8-2 `packages/mcp-tools`

目标：把 MCP tool 定义和注册从 transport 入口中抽出。

范围：

- `createMcpServer(runtime)`。
- `registerZentaoTools(server, runtime)`。
- tool schema 和返回结构。
- tool 调用日志 hook。

验收：

- stdio 和 HTTP 使用同一个 `createMcpServer()`。
- `zentao_search_api`、`zentao_call_api` 和 Bug 场景 tools 行为一致。
- smoke 能列出全部 MCP tools。

### P8-3 `apps/mcp-stdio`

目标：形成正式 npm 发布应用。

范围：

- 新建 stdio 入口。
- 保留 `zentao-bugfix-mcp` bin。
- 清理 npm 发布文件列表。
- 移除 debug/http bin 或转移到对应 app。
- 增加 npm pack smoke。

验收：

- `pnpm build:stdio` 通过。
- `pnpm pack:stdio` 产物只包含必要文件。
- 从 tarball 安装后 `zentao-bugfix-mcp` 能完成 `listTools` smoke。

### P8-4 `apps/mcp-http`

目标：形成正式在线 MCP 服务应用。

范围：

- Streamable HTTP `/mcp`。
- `/healthz`。
- `/api/config`。
- `/api/logs`。
- 静态挂载 `/`。
- 认证、Origin、body limit、错误脱敏。

验收：

- `pnpm build:mcp-http` 通过。
- `pnpm start:mcp-http` 可启动。
- HTTP smoke 可完成 initialize、listTools、callTool。
- 未配置 token 且监听公网地址时拒绝启动或降级到 localhost。

### P8-5 `apps/debug-api`

目标：把本地 Debug HTTP 从正式 MCP HTTP 中拆开。

范围：

- `/api/health`。
- `/api/catalog/search`。
- `/api/rest/call`。
- `/api/bugs`、`/api/bugs/:id`、附件、评论 dry-run。

验收：

- `apps/web` 只访问 `debug-api`。
- Docker 镜像默认不包含 `debug-api`。
- Debug API 默认监听 `127.0.0.1`。

### P8-6 `apps/admin-web`

目标：适配容器内 `/` 部署。

范围：

- Vite `base=/`。
- API base 使用 `/api`。
- 后台登录、配置、连接测试、日志列表继续可用。
- 生产构建资源路径不依赖 dev server。

验收：

- `pnpm build:admin-web` 通过。
- 容器或本地 HTTP MCP 中访问 `/` 能加载静态资源。
- 刷新子路径不 404。

### P8-7 容器化

目标：形成可部署镜像和 compose 示例。

范围：

- `deploy/mcp-http/Dockerfile`。
- `deploy/mcp-http/docker-compose.example.yml`。
- `.dockerignore`。
- `docker:build:mcp-http` 和 `docker:run:mcp-http`。

验收：

- `docker build` 成功。
- `docker run` 后 `/healthz` 成功。
- `/` 页面可访问。
- `/mcp` 未授权请求返回 401，授权后 smoke 通过。
- `/data` 中产生配置和日志文件。

### P8-8 npm 发布规范

目标：形成可发布 npm 包。

范围：

- README 包含安装、AI 客户端配置、环境变量、安全说明。
- `package.json` `files` 白名单。
- `prepack` 验证。
- CHANGELOG 或 release note 模板。

验收：

- `pnpm pack:stdio` 成功。
- 解包检查不包含敏感文件。
- 本地 `npm install -g` tarball 后 CLI 可运行。

### P8-9 测试与验收

自动化验证：

- `pnpm typecheck`
- `pnpm test`
- `pnpm build`
- `pnpm test:mcp-smoke`
- `pnpm test:mcp-http-smoke`
- `pnpm build:web`
- `pnpm build:admin-web`
- `docker:build:mcp-http`
- Docker smoke
- npm pack smoke

真实联调：

- 真实联调地址、账号、密码见仓库根目录 `SENSITIVE.local.md`；该文件不提交。
- 真实写入必须显式开启 `ZENTAO_ALLOW_ALL_REST_WRITE=true`。
- 测试对象使用 `[MCP-E2E]` 前缀。
- Chrome 登录禅道页面核对关键写入结果。
- 不修改禅道源码。

## 12. 安全验收

发布前必须确认：

- npm 包不包含 `.env`、日志、测试账号密码、Docker 构建缓存。
- Docker 镜像不包含测试账号密码、`.git`、`task/`、`docs/`。
- HTTP MCP 非 localhost 部署必须配置认证。
- 后台 API 返回配置时必须脱敏。
- `dryRun=true` 永远不发送真实写请求。
- 默认不允许真实写入 REST POST/PUT/DELETE。
- 请求日志不记录密码、token、Authorization、Cookie、附件内容。
- `ZENTAO_DATA_DIR` 不指向仓库目录。

当前本地验证结果：

- `pnpm typecheck`：通过。
- `pnpm test`：通过，4 个测试文件、16 个用例。
- `pnpm build`：通过。
- `pnpm test:e2e`：通过，REST Explorer dry-run 流程正常。
- `pnpm test:mcp-smoke`：通过，返回 7 个 MCP tools。
- 本地 HTTP MCP smoke：通过，`/mcp` 返回 7 个 MCP tools。
- `pnpm docker:build:mcp-http`：通过，生成 `zentao-mcp-http:local`。
- `pnpm docker:pack:mcp-http:x86`：已补充脚本，默认导出 `dist-docker/zentao-mcp-http-<version>-amd64.tar`；执行时需要 Docker 能正常拉取 `node:20-slim`。
- Docker 容器 smoke：通过，验证 `/healthz`、`/` 和 `/mcp`。
- `pnpm pack:stdio`：通过，产物只包含 stdio bin、dist、README、`.env.example` 和 package metadata。

### 工具测试服务器部署问题记录

2026-05-20 部署到 `工具测试服务器 <zentao-host>` 后补充以下发布注意事项：

| 问题 | 现象 | 处理 | 后续模板影响 |
| --- | --- | --- | --- |
| `/mcp` 重复写响应 | MCP HTTP smoke 触发 `ERR_HTTP_HEADERS_SENT`，容器重启 | HTTP MCP 已重构为 Fastify 分层实现，`routes/mcp.ts` 使用 `reply.hijack()` 接管 MCP 响应，`http/response.ts` 统一处理 raw response 异常 | 已修改源码 |
| Fastify bundle 缺依赖 | x86 镜像容器启动时报 `Cannot find package 'fastify'`，随后报 ESM bundle 动态 require 内置模块 | `apps/mcp-http/tsup.config.ts` 将 Fastify 相关依赖加入 `noExternal`，并注入 `createRequire(import.meta.url)` | Docker 模板无需改，继续只复制 `dist` |
| 数据目录权限 | bind mount 的 `/data` 无法创建 `/data/logs` | 执行 `chown -R 10001:10001 /data/zentao-mcp-http/data` | 文档补充 UID `10001` 要求 |
| 后台 Origin 403 | 浏览器访问后台时 `/api/session` 返回 `HTTP_ORIGIN_FORBIDDEN` | 明确配置 Origin；内网测试环境改为 `ZENTAO_MCP_ALLOWED_ORIGINS=*` 以适配 IP 变化 | Compose 模板补充通配配置，代码支持 `*` |
| `.env` 修改未生效 | `docker compose restart` 后仍然使用旧环境变量 | 使用 `docker compose up -d --force-recreate` | 文档补充环境变量变更后的重建命令 |

## 13. 目录命名规范

- 应用统一放 `apps/*`，只保留启动入口和应用特有逻辑。
- 可复用逻辑统一放 `packages/*`。
- 部署物统一放 `deploy/*`。
- 任务规划统一放 `task/*`。
- 用户文档统一放 `docs/*`。
- 生成 catalog 的脚本和 catalog 数据归属 `packages/zentao-core`。
- 不允许把构建产物提交到源码目录，除非后续明确需要发布静态 snapshot。

## 14. 风险与控制

| 风险 | 表现 | 控制措施 |
| --- | --- | --- |
| stdio 与 HTTP 行为分叉 | 同一 tool 在两个 transport 下结果不同 | 强制共享 `mcp-tools` 和 `zentao-core`，增加双 transport smoke |
| Debug API 被误发到生产 | 生产容器暴露 `/api/rest/call` | Dockerfile 只 copy `apps/mcp-http` 和 `admin-web/dist` |
| npm 包过大或泄露文件 | 发布 admin web、docs、日志、测试配置 | 使用 `files` 白名单和 pack 检查 |
| 容器数据丢失 | 配置和日志写在容器层 | 强制 `ZENTAO_DATA_DIR=/data`，文档要求挂载 volume |
| 后台静态路径错误 | `/` 刷新或资源 404 | Vite `base=/`，HTTP server fallback 到 index |
| 认证默认值不安全 | 内网服务被未授权调用 | 非 localhost 必须配置 token/admin password |
| 拆包破坏导入 | workspace 包循环依赖或类型丢失 | 先抽 core，再抽 tools，再迁移 app |

## 15. 推荐执行顺序

1. 先拆 `packages/zentao-core`，保证所有业务逻辑只有一份。
2. 再拆 `packages/mcp-tools`，保证 stdio 和 HTTP 共享 tool 注册。
3. 新建 `apps/mcp-stdio`，完成 npm pack smoke。
4. 新建 `apps/mcp-http`，完成 `/mcp`、`/api/*`、`/`。
5. 从旧聚合实现拆出 `apps/debug-api`。
6. 调整 `apps/admin-web` 的 `/` 生产路径。
7. 增加 Dockerfile、compose 和容器 smoke。
8. 补发布文档和安全检查。
9. 最后清理旧入口，避免重复发布或重复维护。

## 16. 待确认项

这些问题不阻塞 P8-1 开始，但发布前需要明确：

- npm 包名已调整为非 scoped 的 `zentao-bugfix-mcp`，避免 npm scope 权限阻塞公网发布。
- Docker 镜像名已调整为 `zentao-mcp-http`；如需推送到内部 registry，再通过 `IMAGE_NAME` 覆盖完整仓库名。
- 后台 MVP 认证使用单管理员密码、固定 token，还是登录 session。
- HTTP MCP 是否需要反向代理部署示例，例如 Nginx/Caddy。
- Debug API 是否完全不发布，还是提供单独内部调试镜像。
