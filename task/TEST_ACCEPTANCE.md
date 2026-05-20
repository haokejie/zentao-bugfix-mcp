# 测试与验收

> 文档状态：历史参考，部分过时。
>
> 本文是 P0-P6 阶段的基础验收清单。当前发布验收以 [PUBLISH_DEPLOYMENT_PLAN.md](PUBLISH_DEPLOYMENT_PLAN.md)、[HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md](HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md) 和 `docs/DEPLOYMENT.md` 为准。尤其注意：`zentao_download_file` 在 stdio MCP 中写入 `ZENTAO_ATTACHMENT_DIR` 并返回 `localPath`，在 HTTP MCP 中返回短期 `downloadUrl` 并通过 `/files/download` 流式代理。

## 1. 测试分层

| 层级 | 覆盖对象 | 工具 |
| --- | --- | --- |
| 类型检查 | MCP、Web、shared 类型 | `tsc --noEmit` |
| 单元测试 | config、catalog、normalizer、service | `vitest` |
| 集成测试 | ZentaoClient、Debug HTTP API | `vitest` + mock server |
| MCP smoke | stdio server、tools/list、核心 tools dry-run | MCP SDK client |
| Web 构建 | Vue/Vite 前端 | `vite build` |
| Web e2e | 页面加载、主要交互、错误态 | Playwright |
| 真实联调 | 禅道实例只读 API、附件、dry-run、受控写入 | 手动验收记录 |

## 2. 基础命令目标

重构后 root 脚本应支持：

```bash
pnpm typecheck
pnpm build
pnpm build:mcp
pnpm build:web
pnpm test
pnpm test:mcp-smoke
```

开发服务：

```bash
pnpm dev:http
pnpm dev:web
```

## 3. MCP 验收标准

必须满足：

- `zentao_health_check` 在未配置禅道时返回明确错误或配置缺失，不崩溃。
- `zentao_search_api` 能查到 `/tokens`、`/products/:id/bugs`、`/bugs/:id`。
- `zentao_call_api` 覆盖 135 条已实现 REST v1 route。
- `ZENTAO_ALLOW_ALL_REST_WRITE=false` 时只允许 `GET` 和 `POST /tokens` 真实执行。
- `ZENTAO_ALLOW_ALL_REST_WRITE=true` 时允许 POST/PUT/DELETE 真实执行。
- `zentao_list_bugs` 校验 product/project/execution allowlist。
- `zentao_get_bug` 返回归一化 `summary` 和原始数据。
- `zentao_download_file` 在 stdio MCP 中只写入 `ZENTAO_ATTACHMENT_DIR`；HTTP MCP 返回短期 `downloadUrl`，不默认落盘到容器。
- `zentao_add_bug_comment` 默认 dry-run，开关关闭时拒绝真实写入。
- MCP SDK smoke test 能列出全部 tools。

## 4. Debug HTTP 服务验收标准

必须满足：

- 默认监听 `127.0.0.1`。
- `/api/health` 无需真实写入权限即可调用。
- `/api/catalog/search` 不访问禅道，只查本地 catalog。
- `/api/rest/call` 复用 `zentao_call_api`，返回统一 `ToolEnvelope`。
- `/api/bugs` 和 `/api/bugs/:id` 复用 MCP 的 service 层。
- 写相关 API 通过 `dryRun` 和 `ZENTAO_ALLOW_ALL_REST_WRITE` 控制；`dryRun=true` 永远不真实写入。
- HTTP 返回结构与 `ToolEnvelope` 一致。
- 不在日志中输出 token、password、Cookie。

## 5. Web 前端验收标准

必须满足：

- 使用 Vue 3 + Vite + TypeScript。
- `pnpm dev:web` 启动成功。
- `pnpm build:web` 单独打包成功。
- 页面至少包含：
  - Health 面板
  - API catalog 搜索和 REST v1 Explorer
  - Bug 列表查询
  - Bug 详情查询
  - 附件下载触发
  - 评论 dry-run
- 页面不要求输入禅道账号、密码或 token。
- 页面出现 API 错误时能显示错误码和 message。
- 页面在桌面宽度下无明显布局遮挡；移动端可基本查看调试信息。

## 6. 安全验收标准

必须满足：

- `.env`、`.env.*`、真实附件、token 不进入 git。
- `dryRun=true` 永远不真实写入。
- 当前内网测试环境可开启 `ZENTAO_ALLOW_ALL_REST_WRITE=true` 执行 POST/PUT/DELETE。
- `close/resolve/assign/comment` 分别受独立开关控制。
- 附件路径不能逃逸 `ZENTAO_ATTACHMENT_DIR`。
- 前端不持久化敏感信息。

## 7. 发布验收标准

MCP 包：

- `apps/mcp-stdio/dist` 存在。
- CLI 可通过 `node apps/mcp-stdio/bin/zentao-bugfix-mcp.js` 启动。
- npm files 不包含 Web 前端源码、真实环境变量或附件。

Web 包：

- `apps/web/dist` 存在。
- 可作为静态文件部署或被本地 debug server 静态托管。
- Web 构建不依赖真实禅道环境变量。

## 8. 当前联调环境

- 真实地址、账号、密码保存在仓库根目录 `SENSITIVE.local.md`；该文件不提交。
- 可通过浏览器登录、API 调试和功能页面验证服务行为；需要真实写入时，只在本地 `.env` 中显式设置 `ZENTAO_ALLOW_ALL_REST_WRITE=true`。
- 验收记录模板只保留占位符，真实凭证不要写入可提交文件。

## 9. 验收记录模板

```md
# 验收记录

日期：
提交/分支：
禅道环境：http://<zentao-host>
测试账号：<zentao-account>
测试密码：<zentao-password>

## 命令结果

- pnpm typecheck:
- pnpm build:
- pnpm test:
- pnpm test:mcp-smoke:
- pnpm build:web:

## 功能验证

- health:
- catalog search:
- list bugs:
- get bug:
- download file:
- comment dry-run:

## 风险

-

## 结论

- 通过 / 不通过
```

## 10. 当前验收记录

日期：2026-05-19

- `pnpm typecheck`：通过。
- `pnpm test`：通过，3 个测试文件、11 个用例。
- `pnpm test:mcp-smoke`：通过，列出 7 个 MCP tools。
- `pnpm build:mcp`：通过。
- `pnpm build:web`：通过。
- `pnpm build`：通过。
- `pnpm test:e2e`：通过，REST Explorer 可搜索、选择 route 并 dry-run。
- `/api/health`：通过，真实禅道认证成功，`allRestWriteEnabled=true`。
- `/api/catalog/search?query=bugs&limit=3`：通过。
- `/api/rest/call`：`GET /products` 成功；`DELETE /bugs/:id` dry-run 成功；`POST /comments` 返回 `501 API_ROUTE_NOT_IMPLEMENTED`。
- Bug 场景：产品 1 Bug 列表、Bug 4 详情、Bug 4 评论 dry-run 通过。
- 真实写入：`[MCP-E2E] REST write test ...` 临时产品 create/update/delete 通过。
- 附件：产品 1 当前 Bug 无附件，下载入口已实现但真实附件下载待有业务文件时复验。
- Chrome：已连接用户 Chrome，禅道测试站点页面为已登录状态并可访问。
