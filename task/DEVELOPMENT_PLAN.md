# 开发任务计划

> 文档状态：历史参考，部分过时。
>
> 本文记录 P0-P6 的早期开发计划和验收记录。其中 `packages/mcp`、`pnpm build:mcp` 代表早期聚合包或兼容脚本，不再代表当前模块边界。当前模块边界和发布任务以 [PUBLISH_DEPLOYMENT_PLAN.md](PUBLISH_DEPLOYMENT_PLAN.md) 为准；HTTP MCP 附件下载行为以 [HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md](HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md) 为准。

## 1. 总体进度

| 阶段 | 名称 | 状态 | 目标 |
| --- | --- | --- | --- |
| P0 | MCP 基础骨架 | 已完成 | 当前 stdio MCP 服务、打包、初始 tools |
| P1 | Workspace 架构重构 | 已完成 | 拆分 MCP 包和 Web app，保证独立打包 |
| P2 | MCP 服务层完善 | 已完成 | service 层复用、全量 REST v1 通用调用和错误处理 |
| P3 | Debug HTTP 服务 | 已完成 | 提供本地 API 调试服务，供前端调用 |
| P4 | Vue/Vite 前端 | 已完成 | REST Explorer 和 Bug 调试控制台 |
| P5 | 测试体系 | 已完成 | 单元、集成、MCP smoke、Web e2e |
| P6 | 真实禅道联调与验收 | 已完成 | 对接实际禅道实例完成只读、dry-run 和受控写入验收 |

当前 REST v1 接入修订：

- 禅道源码 `config/apiv1.php` 共 142 条 REST v1 route。
- 135 条 route 有 entry，可通过 `zentao_call_api` 和 `/api/rest/call` catalog-driven 调用。
- 7 条 route 缺少 entry，保留在 catalog 和文档中，调用时返回 `API_ROUTE_NOT_IMPLEMENTED`。
- 受控内网测试允许在本地 `.env` 设置 `ZENTAO_ALLOW_ALL_REST_WRITE=true` 执行真实 POST/PUT/DELETE；`dryRun=true` 永远不发真实写请求。
- 不修改禅道源码；开发和参数确认只读源码目录 `<zentao-source-root>`，本机真实路径见已忽略的 `.codex/project-conventions.md`。

## 2. P1 Workspace 架构重构

目标：让 MCP 和 Web 具备清晰边界，并可独立打包。

任务：

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P1-1 | 新增 `pnpm-workspace.yaml` | 已完成 | workspace 声明 |
| P1-2 | 根 `package.json` 改为 workspace 管理入口 | 已完成 | root scripts |
| P1-3 | 创建 `packages/mcp` 并迁移当前 MCP 代码 | 已完成 | `zentao-bugfix-mcp` |
| P1-4 | 调整 MCP 包内 import、tsconfig、tsup、bin 路径 | 已完成 | `pnpm build:mcp` 通过 |
| P1-5 | 更新 README、AGENTS、docs 中的路径 | 已完成 | 文档路径一致 |
| P1-6 | 保留或迁移 `scripts/extract-zentao-api-v1.mjs` 并确认 catalog 输出路径 | 已完成 | catalog 生成命令可用 |

验收：

- `pnpm build:mcp` 成功。
- `pnpm --filter zentao-bugfix-mcp typecheck` 成功。
- MCP SDK smoke test 能列出全部 tools。
- npm 发布文件清单只包含 MCP 需要的内容。

验收记录：

- `pnpm typecheck`：通过。
- `pnpm build:mcp`：通过。
- `pnpm build:web`：通过。
- `pnpm build`：通过。
- `pnpm smoke:mcp`：通过。
- `node packages/zentao-core/scripts/extract-zentao-api-v1.mjs ...`：通过。

## 3. P2 MCP 服务层完善

目标：把 tool handler 中的业务逻辑抽到 service 层，便于 MCP 和 HTTP 调试服务复用。

任务：

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P2-1 | 新增 `ZentaoService` | 已完成 | `packages/zentao-core/src/services/zentao-service.ts` |
| P2-2 | MCP tools 改为调用 service | 已完成 | tool handler 只负责 schema 和 envelope |
| P2-3 | 细化 `ToolEnvelope` 和错误码 | 已完成 | HTTP 与 MCP 复用 envelope，错误码写入工具契约 |
| P2-4 | 补充 allowlist 校验和请求摘要 | 已完成 | 读写操作安全边界一致 |
| P2-5 | 阅读禅道源码确认 REST v1 路由和 Bug 常用字段 | 已完成 | catalog、normalizer 保留 raw 并输出 summary |

验收：

- 现有 7 个 tools 行为不回退。
- 只读工具返回 `summary` 和 `raw`。
- 写操作开关关闭时稳定拒绝。
- `zentao_call_api` 覆盖 135 条已实现 route，不能绕过写操作。

## 4. P3 Debug HTTP 服务

目标：启动本地 Web server，支持功能测试和 API 调试。

任务：

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P3-1 | 选择轻量 HTTP 框架 | 已完成 | Node 原生 HTTP |
| P3-2 | 新增 `apps/debug-api/src/debug-server.ts` | 已完成 | 本地 HTTP 服务入口 |
| P3-3 | 实现 `/api/health` | 已完成 | 配置和认证状态 |
| P3-4 | 实现 `/api/catalog/search` | 已完成 | catalog 查询 |
| P3-5 | 实现 `/api/bugs` 和 `/api/bugs/:id` | 已完成 | Bug 列表和详情 |
| P3-6 | 实现附件下载和评论 dry-run API | 已完成 | 文件下载、评论预览 |
| P3-7 | 增加 CORS 和本地监听限制 | 已完成 | 默认只监听 `127.0.0.1` |
| P3-8 | 实现 `/api/rest/call` 通用调试入口 | 已完成 | 与 `zentao_call_api` 参数和 envelope 一致 |

验收：

- `pnpm dev:http` 可启动本地服务。
- 未配置禅道时 `/api/health` 返回明确配置状态。
- 配置禅道后只读 API 可调试。
- 通用写接口默认受 `ZENTAO_ALLOW_ALL_REST_WRITE` 控制，`dryRun=true` 永远不真实写入。

验收记录：

- `pnpm typecheck`：通过。
- `pnpm build:mcp`：通过。
- `pnpm smoke:mcp`：通过，仍列出 7 个 tools。
- `GET /api/health`：通过，真实测试环境认证成功，返回 `authenticated=true`。
- `GET /api/catalog/search?query=bugs&limit=3`：通过，返回 catalog envelope。
- `pnpm dev:http`：可启动，使用 `ZENTAO_DEBUG_PORT=4322` 验证 `/api/health` 后手动停止。

## 5. P4 Vue/Vite 前端

目标：提供本地调试控制台，降低 MCP tool 和禅道 API 联调成本。

任务：

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P4-1 | 初始化 `apps/web` | 已完成 | Vue 3 + Vite + TypeScript |
| P4-2 | 配置 Vite proxy | 已完成 | `/api` 代理到 Debug HTTP 服务 |
| P4-3 | 开发 Health 面板 | 已完成 | 显示 base URL、认证、写开关 |
| P4-4 | 开发 REST v1 Explorer | 已完成 | query/category/method 搜索、route 选择、path/query/body 输入 |
| P4-5 | 开发 Bug 列表和详情页 | 已完成 | scope/id 查询、详情 JSON |
| P4-6 | 开发附件下载和评论 dry-run 面板 | 已完成 | 本地路径、dry-run 内容 |
| P4-7 | 增加基础错误态和 loading 态 | 已完成 | 可用的调试体验 |

验收：

- `pnpm dev:web` 可启动 Vite。
- `pnpm build:web` 可单独打包前端。
- 页面不要求用户输入禅道密码或 token。
- REST Explorer 支持 dry-run/真实调用切换；真实写入仍由服务端 `ZENTAO_ALLOW_ALL_REST_WRITE` 控制。

验收记录：

- `pnpm build:web`：通过。

## 6. P5 测试体系

目标：覆盖核心安全边界和前端调试流程。

任务：

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P5-1 | 引入测试框架 | 已完成 | `vitest`、`@playwright/test` |
| P5-2 | 单测 catalog 统计和路由匹配 | 已完成 | 142/135/7、missing entry、path params |
| P5-3 | 单测 `zentao_call_api` 安全边界 | 已完成 | dry-run、写开关、真实 non-GET |
| P5-4 | 单测方法拒绝和缺 entry | 已完成 | method not allowed、missing entry |
| P5-5 | 集成测试 Debug HTTP API | 已完成 | `/api/rest/call` envelope |
| P5-6 | MCP smoke test 脚本化 | 已完成 | `pnpm test:mcp-smoke` |
| P5-7 | Web e2e | 已完成 | Playwright 覆盖 REST Explorer |

验收：

- `pnpm test` 可运行自动化测试。
- `pnpm typecheck` 覆盖 MCP 和 Web。
- `pnpm build` 同时构建 MCP 和 Web。

## 7. P6 真实禅道联调

目标：用实际禅道实例完成只读、dry-run 和受控写入验收。

当前联调环境：

- 真实地址、账号、密码保存在仓库根目录 `SENSITIVE.local.md`；该文件不提交。
- 文档、示例和验收记录只保留占位符；其他环境凭证不得写入仓库。

任务：

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P6-1 | 配置真实 `ZENTAO_BASE_URL`、账号和 token | 准备就绪 | 本地 `.env` |
| P6-2 | 验证 token 获取和 health check | 已完成 | health 成功，`authenticated=true` |
| P6-3 | 验证 catalog 和 `/api/rest/call` GET | 已完成 | `/products?limit=1` 成功 |
| P6-4 | 验证产品/项目/执行 Bug 列表 | 已完成 | `product=1` 返回 Bug 4 |
| P6-5 | 验证 Bug 详情字段 | 已完成 | Bug 4 `summary/raw` 对齐 |
| P6-6 | 验证评论 dry-run | 已完成 | Bug 4 dry-run 不写入禅道 |
| P6-7 | 受控真实写入验证 | 已完成 | `[MCP-E2E]` 临时产品 create/update/delete 成功 |

验收：

- `dryRun=true` 不发生真实写入。
- 真实写入必须开启 `ZENTAO_ALLOW_ALL_REST_WRITE=true`，并使用 `[MCP-E2E]` 前缀临时数据。
- 不泄露 token 和附件到仓库。
- 联调记录写入任务备注或验收记录。

验收记录：

- `pnpm typecheck`：通过。
- `pnpm test`：通过，3 个测试文件、11 个用例。
- `pnpm test:mcp-smoke`：通过，列出 7 个 MCP tools。
- `pnpm build:mcp`：通过。
- `pnpm build:web`：通过。
- `pnpm build`：通过。
- `pnpm test:e2e`：通过，REST Explorer 搜索和 dry-run 调用。
- Debug HTTP `/api/health`：通过，`authenticated=true`，`allRestWriteEnabled=true`，catalog 统计为 142/135/7。
- Debug HTTP `/api/rest/call`：`GET /products` 成功；`DELETE /bugs/:id` dry-run 成功；`POST /comments` 返回 `501 API_ROUTE_NOT_IMPLEMENTED`。
- Debug HTTP Bug 场景：`GET /api/bugs?scope=product&id=1&limit=1` 返回 Bug 4；`GET /api/bugs/4` 返回 summary；`POST /api/bugs/4/comment/dry-run` 成功。
- 真实写入：通过 `/api/rest/call` 创建 `[MCP-E2E]` 临时产品 ID 3，随后 PUT 更新名称并 DELETE 删除。
- Chrome：连接用户 Chrome 成功，禅道测试站点已有登录态并可打开。
