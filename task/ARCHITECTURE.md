# 目标架构设计

> 文档状态：已被取代，仅保留为早期架构草案。
>
> 本文中的 `packages/mcp` 聚合包、`packages/shared` 可选包、`src/mcp/server.ts`、`dev:http` 隶属 MCP 包等设计，已经被 P8 多应用架构取代。当前有效架构以 [PUBLISH_DEPLOYMENT_PLAN.md](PUBLISH_DEPLOYMENT_PLAN.md)、[HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md](HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md) 和实际目录 `apps/*`、`packages/*` 为准。

## 1. 架构目标

- MCP 服务和 Web 前端边界清晰。
- MCP 服务可独立打包、独立作为 stdio server 运行。
- Web 前端可独立打包，用于本地功能测试和 API 调试。
- Debug HTTP 服务只用于开发/调试，不替代 MCP 协议。
- 禅道 API 调用、安全开关、字段归一化逻辑只实现一份，供 MCP 和 Debug HTTP 服务复用。

## 2. 推荐目录

```text
zentao-bugfix-mcp/
├── apps/
│   └── web/
│       ├── src/
│       │   ├── pages/
│       │   ├── components/
│       │   ├── services/
│       │   └── main.ts
│       ├── index.html
│       ├── package.json
│       ├── tsconfig.json
│       └── vite.config.ts
├── packages/
│   ├── mcp/
│   │   ├── src/
│   │   │   ├── mcp/
│   │   │   │   └── server.ts
│   │   │   ├── http/
│   │   │   │   └── debug-server.ts
│   │   │   ├── services/
│   │   │   │   └── zentao-service.ts
│   │   │   ├── tools/
│   │   │   ├── zentao/
│   │   │   ├── utils/
│   │   │   ├── config.ts
│   │   │   └── version.ts
│   │   ├── bin/
│   │   ├── data/
│   │   ├── scripts/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── tsup.config.ts
│   └── shared/
│       ├── src/
│       │   ├── contracts/
│       │   ├── errors.ts
│       │   └── index.ts
│       └── package.json
├── docs/
├── task/
├── package.json
└── pnpm-workspace.yaml
```

`packages/shared` 是可选模块。第一轮可以不强制拆出，等前端和 MCP 都需要共享类型后再抽。

## 3. 运行关系

```mermaid
flowchart LR
  Z["禅道 REST v1\napi.php/v1"] --> C["ZentaoClient"]
  C --> S["ZentaoService"]
  S --> M["MCP stdio tools"]
  S --> H["Debug HTTP API"]
  H --> W["Vue/Vite Web"]
  M --> A["AI 客户端"]
```

说明：

- `ZentaoClient`：只处理 HTTP、token、下载、超时。
- `ZentaoService`：封装业务场景，例如 list bugs、get bug、download file、dry-run comment。
- `MCP stdio tools`：把 `ZentaoService` 包成 MCP tool，是正式 AI 客户端入口，通过 stdio 传输 MCP JSON-RPC，不监听 HTTP 端口。
- `Debug HTTP API`：把 `ZentaoService` 包成本地 HTTP API，只用于开发、curl/Postman 调试和 Web 调试台，不替代 MCP 协议。
- `Vue/Vite Web`：只调用 Debug HTTP API，不直接访问禅道，避免暴露 token。

## 4. MCP 包设计

包名建议：

```json
{
  "name": "zentao-bugfix-mcp",
  "bin": {
    "zentao-bugfix-mcp": "./bin/cli.js"
  }
}
```

入口：

| 入口 | 用途 |
| --- | --- |
| `src/mcp/server.ts` | MCP stdio server |
| `src/http/debug-server.ts` | 本地调试 HTTP server |
| `bin/cli.js` | MCP CLI |
| `bin/debug.js` | 可选，本地 Debug HTTP CLI |

构建：

```bash
pnpm --filter zentao-bugfix-mcp build
```

输出：

```text
apps/mcp-stdio/dist/
```

## 5. Web 包设计

技术栈：

- Vue 3 最新稳定版。
- Vite 最新稳定版。
- TypeScript。
- 原生 CSS 或轻量组件结构，先不引入 UI 框架，避免早期依赖膨胀。

包名建议：

```json
{
  "name": "@zentao-bugfix/web",
  "private": true
}
```

构建：

```bash
pnpm --filter @zentao-bugfix/web build
```

输出：

```text
apps/web/dist/
```

## 6. Web 页面范围

MVP 调试页包含：

- 配置状态：base URL、认证状态、写开关、attachment dir。
- API catalog 搜索：按 query/category/method 查询。
- Bug 查询：选择 product/project/execution，输入 ID，读取 Bug 列表。
- Bug 详情：输入 Bug ID，读取详情和 raw JSON。
- 附件下载：输入 file ID，触发下载并显示本地路径。
- 评论 dry-run：输入 Bug ID 和评论内容，默认只 dry-run。

明确不做：

- 不在浏览器存储禅道密码或 token。
- 不提供默认真实写入按钮。
- 不在前端直接调用禅道跨域接口。
- 不实现登录页，配置仍从本地环境变量读取。

## 7. Debug HTTP API

建议本地监听：

```text
http://127.0.0.1:4321
```

建议 API：

| Method | Path | 说明 |
| --- | --- | --- |
| `GET` | `/api/health` | 对应 `zentao_health_check` |
| `GET` | `/api/catalog/search` | 对应 `zentao_search_api` |
| `POST` | `/api/rest/call` | 对应 `zentao_call_api`，全量 REST v1 调试 |
| `GET` | `/api/bugs` | 对应 `zentao_list_bugs` |
| `GET` | `/api/bugs/:id` | 对应 `zentao_get_bug` |
| `POST` | `/api/files/:id/download` | 对应 `zentao_download_file` |
| `POST` | `/api/bugs/:id/comment/dry-run` | 对应 `zentao_add_bug_comment` dry-run |

规则：

- Debug HTTP 服务默认只监听 `127.0.0.1`。
- `dryRun=true` 永远不发真实写请求。
- `ZENTAO_ALLOW_ALL_REST_WRITE=true` 时，`/api/rest/call` 可执行已实现 REST v1 的 POST/PUT/DELETE；当前仅用于内网测试环境。
- HTTP 返回结构复用 `ToolEnvelope`。

## 8. REST Catalog 生成链路

REST v1 接口目录不手工维护，由 `packages/zentao-core/scripts/extract-zentao-api-v1.mjs` 从禅道源码生成：

```mermaid
flowchart LR
  R["config/apiv1.php"] --> G["extract-zentao-api-v1.mjs"]
  E["api/v1/entries/*.php"] --> G
  G --> J["packages/zentao-core/data/zentao-api-v1-catalog.json"]
  G --> D["docs/ZENTAO_API_V1.md"]
  J --> C["zentao_search_api / zentao_call_api"]
  J --> H["Debug HTTP / REST Explorer"]
```

生成脚本需要同时输出机器可读 catalog 和人可读接口文档。catalog 中必须包含路由、entry、method、字段、必填字段、path params、接口用途、参数来源、源码调用、返回结构和调用提示。AI 查询接口用途或 URL 中 `:id` 来源时，应优先使用 `zentao_search_api` 返回的 catalog 元数据。

## 9. 根脚本设计

root `package.json` 建议：

```json
{
  "private": true,
  "scripts": {
    "build": "pnpm -r build",
    "build:mcp": "pnpm --filter zentao-bugfix-mcp build",
    "build:web": "pnpm --filter @zentao-bugfix/web build",
    "dev:mcp": "pnpm --filter zentao-bugfix-mcp dev",
    "dev:http": "pnpm --filter zentao-bugfix-mcp dev:http",
    "dev:web": "pnpm --filter @zentao-bugfix/web dev",
    "typecheck": "pnpm -r typecheck",
    "test": "pnpm -r test"
  }
}
```
