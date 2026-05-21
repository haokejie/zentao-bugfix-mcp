# MCP 工具契约

开发、修改或废弃 tool 时，先按 [DEVELOPMENT.md](DEVELOPMENT.md) 的流程阅读禅道源码并确认安全边界，再更新本文档。

## 协议与入口边界

- MCP tools 通过 `stdio` 暴露，正式入口是 `apps/mcp-stdio/bin/zentao-bugfix-mcp.js`、`pnpm start:mcp` 或开发态 `pnpm dev:mcp`。
- 在线 MCP tools 通过 Streamable HTTP 暴露，正式入口是 `apps/mcp-http/bin/zentao-bugfix-mcp-http.js`、`pnpm start:mcp-http` 或开发态 `pnpm dev:mcp-http`，默认 endpoint 为 `/mcp`。
- Debug HTTP 入口 `apps/debug-api/bin/zentao-bugfix-debug.js`、`pnpm dev:http` 和 `pnpm start:http` 只用于本地调试。它复用同一套 service 和 tool 契约，但不是 MCP 协议。
- Vue/Vite 调试台只通过 Debug HTTP 调用 `zentao_*` 能力，不直接访问禅道服务。
- 在线后台页面挂载在 `/`，后台管理 API 使用 `/api/*`，用于禅道配置和请求日志，不属于 MCP JSON-RPC endpoint。

## 通用返回格式

所有 tool 都以 JSON 文本返回统一包裹结构：

```ts
type ToolEnvelope<T> = {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    detail?: unknown;
  };
  meta: {
    source: "zentao-rest-v1" | "zentao-local-catalog";
    fetchedAt: string;
  };
};
```

## Catalog 元数据来源

`zentao_search_api` 和 `zentao_call_api` 使用的 REST v1 catalog 由 `packages/zentao-core/scripts/extract-zentao-api-v1.mjs` 从禅道源码自动生成，生成物包括：

- `packages/zentao-core/data/zentao-api-v1-catalog.json`
- `docs/ZENTAO_API_V1.md`

脚本读取 `config/apiv1.php` 和 `api/v1/entries/*.php`，提取 route、method、entry、字段、必填字段和 path params，并补充以下源码推断信息：

| 字段 | 作用 |
| --- | --- |
| `summary` | 接口用途摘要，例如查询列表、读取详情、创建、更新、删除或执行动作 |
| `pathParamDetails` | URL 参数含义和来源，例如 `id` 对应 `productID`，来源可先调用 `GET /products` |
| `queryParamDetails` | query/filter 参数及默认值 |
| `bodyFieldDetails` | body/request 字段来源、是否必填和默认值 |
| `controllerCalls` / `modelCalls` | entry 内调用的禅道 controller/model，便于追溯源码行为 |
| `responseShape` | 返回结构摘要，例如列表字段、顶层字段、成功消息 |
| `writeEffect` | 写接口的效果类型和目标资源 |
| `usageHints` | 给 AI 和调试台使用的调用提示，例如 ID 从哪里取、写入前先 dry-run |

这些生成物不要手工修改；需要补全说明时，应增强生成脚本或新增可合并的 annotation 数据层后重新生成。

## zentao_health_check

检查 MCP 配置、catalog 状态、认证能力和写操作开关。

输入：

```ts
type Input = {
  forceTokenRefresh?: boolean;
};
```

输出：

```ts
type Output = {
  configured: boolean;
  baseUrl?: string;
  apiBasePath: "/api.php/v1";
  authenticated: boolean;
  authError?: unknown;
  credentials: {
    tokenConfigured: boolean;
    accountConfigured: boolean;
    passwordConfigured: boolean;
  };
  catalogStats: {
    routes: number;
    implementedRoutes: number;
    missingRoutes: number;
    entries: number;
    implementedEntries: number;
  };
  writeCommentEnabled: boolean;
  assignBugEnabled: boolean;
  confirmBugEnabled: boolean;
  resolveBugEnabled: boolean;
  closeBugEnabled: boolean;
  allRestWriteEnabled: boolean;
  attachmentDir: string;
};
```

## zentao_get_workflow_guide

按模块读取内置禅道 Bug 修复工作流指南。该工具只返回本地指南内容，不访问禅道服务，用于只安装 MCP、未额外配置 Codex skill 的客户端按需载入工作流。

输入：

```ts
type Input = {
  topic?:
    | "index"
    | "workflow-bugfix"
    | "mcp-tools"
    | "api-catalog"
    | "api-bugs"
    | "api-context"
    | "write-actions"
    | "attachments"
    | "failure-handling";
};
```

输出：

```ts
type Output = {
  name: "zentao-fix-bug";
  version: string;
  generatedFrom: "apps/zentao-fix-bug";
  topic: string;
  title: string;
  source: string;
  content: string;
  recommendedNextTopics: string[];
  availableTopics: Array<{ id: string; title: string }>;
};
```

规则：

- 默认 `topic=index`，只返回模块目录和使用建议。
- `version` 随生成数据同步为 stdio MCP 包版本。
- 指南源文件在 `apps/zentao-fix-bug`，通过 `pnpm build:skill` 同步生成 `packages/zentao-core/data/workflow-guides.json`。
- 该工具不能安装或注册客户端 skill；它只提供跨客户端可用的内置工作流说明。
- REST v1 路由事实仍以 `zentao_search_api` 和 catalog 为准，指南不能替代 catalog 查询。

## zentao_search_api

查询本地 API catalog，不访问禅道服务。

输入：

```ts
type Input = {
  query?: string;
  category?: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  implementedOnly?: boolean;
  limit?: number;
};
```

输出为 catalog 摘要、分类统计和匹配 route 列表。`limit` 最大 200，默认可一次返回当前源码 catalog 的全部 142 条 route。返回 route 会携带生成脚本补全的接口说明、参数来源、字段信息、返回结构和调用提示，AI 应先查询 catalog，再决定 `zentao_call_api` 的 `pathParams`、`query` 和 `body`。

## zentao_call_api

调用 catalog 中已登记且已实现 entry 的 REST v1 API。

输入：

```ts
type Input = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  pathParams?: Record<string, unknown>;
  query?: Record<string, unknown>;
  body?: unknown;
  dryRun?: boolean;
};
```

规则：

- `path` 必须命中本地 catalog，例如 `/products/:id/bugs`。
- `pathParams` 用于替换 `:id` 等路径参数。
- 默认可执行 `GET`。
- `POST /tokens` 作为认证例外允许执行。
- `dryRun=true` 时只返回请求摘要，永远不访问禅道。
- `POST`、`PUT`、`DELETE` 真实执行需要 `ZENTAO_ALLOW_ALL_REST_WRITE=true`。
- 有 route 但缺少 entry 的接口返回 `API_ROUTE_NOT_IMPLEMENTED`。

## Debug HTTP: POST /api/rest/call

Debug HTTP 的通用 REST v1 调试入口，输入与 `zentao_call_api` 一致，返回同一个 `ToolEnvelope`。前端 REST Explorer 只调用该入口，不直接访问禅道。

## zentao_list_bugs

按产品、项目或执行维度读取 Bug 列表。

输入：

```ts
type Input = {
  scope: "product" | "project" | "execution";
  id: number;
  status?: string;
  browseType?: string;
  assignedTo?: string;
  keyword?: string;
  page?: number;
  limit?: number;
};
```

规则：

- `scope=product` 调用 `/products/:id/bugs`。
- `scope=project` 调用 `/projects/:id/bugs`。
- `scope=execution` 调用 `/executions/:id/bugs`。
- 若配置了 `ZENTAO_ALLOWED_PRODUCTS`、`ZENTAO_ALLOWED_PROJECTS` 或 `ZENTAO_ALLOWED_EXECUTIONS`，`id` 必须在 allowlist 内。

## zentao_list_my_work

读取当前登录用户的禅道“我的工作”列表。默认查询“指派给我的 Bug”，不需要产品、项目或执行 ID。

输入：

```ts
type Input = {
  mode?: "bug" | "task" | "story" | "todo" | "issue" | "risk" | "meeting";
  type?: string;
  date?: string;
  order?: string;
  page?: number;
  limit?: number;
};
```

默认值：

- `mode=bug`
- `type=assignedTo`
- `order=id_desc`
- `page=1`
- `limit=20`

输出：

```ts
type Output = {
  mode: string;
  type: string;
  date?: string;
  order: string;
  page: number;
  limit: number;
  total: number;
  items: unknown[];
  raw: unknown;
};
```

规则：

- 调用 REST v1 `/user?fields=<mode>`。
- 空参数等价于 `/user?fields=bug&type=assignedTo&order=id_desc&page=1&limit=20`。
- `bug` 模式下 `items` 返回现有 Bug summary 归一化结果。
- `task`、`story`、`todo`、`issue`、`risk`、`meeting` 初版保留原始 item。
- `todo` 使用 `date` 参数，默认 `before`；`issue`、`risk`、`meeting` 受禅道版本和源码固定参数影响，可能返回空列表。
- 该工具只查询当前 token 对应用户，不支持传任意账号。
- 不调用 `GET /bugs`；`GET /bugs` 在当前源码中仍要求 product。

## zentao_get_bug

读取单个 Bug 详情。

输入：

```ts
type Input = {
  bugId: number;
};
```

输出包含原始字段和 `summary` 归一化摘要。

## zentao_download_file

获取禅道附件。

输入：

```ts
type Input = {
  fileId: number;
  fileName?: string;
};
```

stdio MCP 输出：

```ts
type StdioOutput = {
  id: number;
  name: string;
  mimeType?: string;
  size: number;
  localPath: string;
};
```

HTTP MCP 输出：

```ts
type HttpOutput = {
  id: number;
  name?: string;
  mode: 'signed-url';
  transport: 'http';
  downloadUrl: string;
  expiresAt: string;
  expiresInSeconds: number;
  usage: string;
};
```

规则：

- stdio MCP 运行在用户本机，文件写入 `ZENTAO_ATTACHMENT_DIR`，返回 `localPath`。
- HTTP MCP 运行在服务器或容器内，不默认把附件落盘到容器；tool 返回短期 `downloadUrl`。
- HTTP `downloadUrl` 对应 `GET /files/download?token=...`，服务端校验一次性 token 后从禅道实时拉取附件并 stream 给客户端。
- HTTP 下载 token 默认 10 分钟过期，可通过 `ZENTAO_MCP_FILE_DOWNLOAD_TOKEN_TTL_SECONDS` 调整。
- HTTP 下载 token 一次性使用，请求日志不能记录 token 或完整下载 URL。
- 文件名会做基本清理，避免路径穿越和响应头注入。

## zentao_add_bug_comment

准备回写 Bug 评论。

输入：

```ts
type Input = {
  bugId: number;
  comment: string;
  dryRun?: boolean;
};
```

规则：

- 默认 `dryRun=true`。
- `ZENTAO_ALLOW_WRITE_COMMENT` 不为 `true` 时拒绝真实写入。
- 当前 REST v1 catalog 中 `/comments` 缺少 entry，独立评论保持 dry-run，不走 legacy 替代。
- 需要真实评论内容时，使用 REST v1 已实现动作接口自身支持的字段，例如 assign、resolve、close 等 route 的 body。

## zentao_confirm_bug

确认 Bug，封装 REST v1 `POST /bugs/:id/confirm`。

输入：

```ts
type Input = {
  bugId: number;
  assignedTo?: string;
  mailto?: string | string[];
  comment?: string;
  pri?: string | number;
  type?: string;
  status?: string;
  deadline?: string;
  dryRun?: boolean;
};
```

规则：

- 默认 `dryRun=true`。
- `dryRun=true` 时只返回请求摘要，不访问禅道写接口。
- 真实写入必须设置 `ZENTAO_ALLOW_CONFIRM_BUG=true`。
- 请求走 catalog 中已实现的 `/bugs/:id/confirm`，不调用 legacy endpoint。
- 未传字段不主动覆盖，由禅道 entry 按旧 Bug 数据和原生表单逻辑处理。

## zentao_resolve_bug

解决 Bug，封装 REST v1 `POST /bugs/:id/resolve`。

输入：

```ts
type Input = {
  bugId: number;
  resolution: "fixed" | "duplicate" | "wontfix" | "postponed" | "external" | "bydesign" | "notrepro";
  resolvedBuild?: string | number;
  resolvedDate?: string;
  duplicateBug?: number;
  assignedTo?: string;
  uid?: string;
  comment: string;
  verificationResult: string;
  dryRun?: boolean;
};
```

规则：

- 默认 `dryRun=true`。
- `dryRun=true` 时只返回请求摘要，不访问禅道写接口。
- 真实写入必须设置 `ZENTAO_ALLOW_RESOLVE_BUG=true`。
- `resolution=fixed` 时 `resolvedBuild` 必填。
- `resolution=duplicate` 时 `duplicateBug` 必填。
- `verificationResult` 必填，并会合并进最终 action `comment`。
- 请求走 catalog 中已实现的 `/bugs/:id/resolve`，不调用 legacy endpoint。
