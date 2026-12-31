# 开发规范

## 1. 基本原则

- 默认只读；通用 REST v1 写入必须开启 `ZENTAO_ALLOW_ALL_REST_WRITE`，场景写工具还必须按动作单独开关。
- 先读禅道源码，再改 MCP 代码；不能只根据页面文档或猜测实现。
- 禅道源码目录只允许阅读和验证，不允许修改、格式化、重构、提交或写入任何文件。
- MCP Server 只负责禅道访问、字段归一化、附件下载和安全回写，不负责修改业务代码仓库。
- 工具数量保持克制，优先暴露稳定的场景工具和少量通用查询能力。
- MCP 参数按 `data/tools.json` 校验，其他外部输入由对应入口校验，所有工具输出必须使用统一 `ToolEnvelope`。

## 2. 源码依据

禅道源码位置：

```text
<zentao-source-root>
```

开发前必须确认的源码位置：

| 目的 | 源码位置 |
| --- | --- |
| API 入口和版本解析 | `www/api.php` |
| REST v1 路由分发 | `framework/api/router.class.php` |
| REST v1 路由表 | `config/apiv1.php` |
| REST v1 entry 实现 | `api/v1/entries/*.php` |
| Bug 业务逻辑 | `module/bug/` |
| 文件/附件逻辑 | `module/file/`、`api/v1/entries/file*.php`、`api/v1/entries/zfile*.php` |
| 评论/操作历史 | `module/action/` 和相关 entry |

当前已确认 REST v1 对外基路径：

```text
${ZENTAO_BASE_URL}/api.php/v1
```

如果禅道部署在子目录，`ZENTAO_BASE_URL` 必须配置为包含该 `webRoot` 的站点根路径。

## 3. 目录职责

后端使用 Rust 1.95+、Cargo 和 `Cargo.lock`。`apps/server` 是唯一后端包，两个 Vue 应用、生成脚本和独立客户端测试由 pnpm 管理。

| 路径 | 职责 |
| --- | --- |
| `apps/server/src/main.rs` | 解析命令，按运行模式初始化 Tokio 和服务 |
| `apps/server/src/core/` | 配置、认证、禅道 REST、查询和写操作策略、归一化、附件流、错误和返回格式 |
| `data/tools.json`、`apps/server/src/mcp.rs` | 工具元数据、JSON Schema、参数默认值、rmcp 注册和传输适配 |
| `apps/server/src/http/` | Axum 路由、鉴权、Session、管理配置与日志、一次性附件票据、静态资源和本地调试 |
| `apps/mcp-stdio`、`scripts/pack-stdio.mjs` | 供本地安装的 npm 启动入口和打包脚本 |
| `apps/web`、`apps/admin-web` | 调试台和在线管理后台 |
| `tests/` | TypeScript MCP SDK 客户端、模拟禅道、HTTP 和 Playwright 联调测试 |

## 4. 运行入口与协议边界

运行同一二进制时每次只选择一种模式。stdio 的 stdout 专用于 JSON-RPC，日志写入 stderr。工具发现和指南不访问禅道。

| 模式 | 启动 | 接口 |
| --- | --- | --- |
| stdio | `pnpm dev:stdio` | 每条连接独立进程，客户端也可直接运行原生文件 |
| http | `pnpm dev:mcp-http` | 默认 4333，提供 `/mcp`、`/healthz`、`/files/download`、`/api/*` 和管理页面 |
| debug | `pnpm dev:debug-api` | 默认 4321，仅供本地 `apps/web` 调试，不注册管理或 MCP 路由 |

两个 MCP 入口复用一个工具表和服务实现。Debug 在解析 HTTP 参数后复用同一套校验和业务方法。持久化与管理登录仅在 http 模式初始化。

## 5. REST v1 Catalog 生成规范

`data/zentao-api-v1-catalog.json` 和 `docs/ZENTAO_API_V1.md` 是生成物，不能手工维护。生成器不内置本机源码路径，必须使用以下任一方式指定源码目录。

单次执行时传入命令参数：

```bash
node scripts/extract-zentao-api-v1.mjs "/absolute/path/to/zentaopms"
```

连续执行时设置环境变量：

```bash
export ZENTAO_SOURCE_ROOT="/absolute/path/to/zentaopms"
node scripts/extract-zentao-api-v1.mjs
```

- 同时提供时，命令参数优先于 `ZENTAO_SOURCE_ROOT`。
- 未提供任一来源时，脚本立即报错，不生成文件。
- 真实路径只用于读取源码；catalog 和生成文档中的 `sourceRoot` 固定写为 `<zentao-source-root>`。
- 本项目维护者的真实本机路径只记录在已忽略的 `.codex/project-conventions.md`，禁止复制到公开文档或生成物。

生成脚本读取：

- `config/apiv1.php`：REST v1 route 到 entry 的映射。
- `api/v1/entries/*.php`：entry 类、HTTP method、字段、必填字段、query/body 参数、controller/model 调用和返回结构。

生成 catalog 必须保留：

- `path`、`method`、`entry`、`entryFile`、`implemented`。
- `pathParams`、`pathParamDetails`，用于说明 URL 中 `:id` 等参数的业务含义和来源。
- `queryParams`、`queryParamDetails`，用于说明 GET/filter 类参数。
- `bodyFieldDetails`、`requiredFields`，用于说明 POST/PUT/action 的 request/body 字段和必填约束。
- `controllerCalls`、`modelCalls`，用于追溯源码行为。
- `responseShape`，用于说明返回是列表、对象还是成功消息，以及可优先读取的顶层字段。
- `writeEffect`、`usageHints`，用于帮助 AI 判断接口效果、写入风险和调用前置数据来源。

如果需要补充接口说明，优先增强 `scripts/extract-zentao-api-v1.mjs` 的解析和推断规则，再重新生成。后续如果确实需要人工业务注释，应新增独立 annotation 数据层并在生成时合并，仍不要直接修改生成后的 JSON 或 Markdown。

## 6. 新增或修改 Tool 流程

1. 阅读 `docs/REQUIREMENTS.md` 和 `docs/TOOL_CONTRACT.md`，确认是否属于当前阶段范围。
2. 只读方式阅读禅道源码，确认路由、entry、HTTP method、字段、权限和返回结构；不得修改禅道源码项目。
3. 必要时重新生成 `data/zentao-api-v1-catalog.json` 和 `docs/ZENTAO_API_V1.md`。
4. 在 `data/tools.json` 中定义工具，在 `apps/server/src/core/service.rs` 中实现调用，名称必须使用 `zentao_*` 前缀。
5. 用 JSON Schema Draft 7 声明类型、必填项、默认值和枚举。工具发现和运行时校验使用同一份定义。
6. 禅道请求逻辑优先放到 `apps/server/src/core/client.rs` 或独立模块，避免 tool handler 内堆复杂 HTTP 细节。
7. 需要归一化字段时放到 `apps/server/src/core/normalize.rs`，同时保留 `raw` 原始响应，避免丢失禅道部署差异。
8. 更新 `docs/TOOL_CONTRACT.md`、`README.md` 和相关需求/计划文档。
9. 如果修改 `apps/zentao-fix-bug` 的指南源文件，运行 `pnpm build:skill` 同步 `data/workflow-guides.json`。
10. 至少运行 `pnpm typecheck` 和 `pnpm build:mcp`。
11. 能本地 smoke test 时，用 MCP SDK client 验证 `listTools` 和目标 tool 的 dry-run 或只读调用。

## 7. Tool 命名和契约

- tool 名称统一为 `zentao_<verb>_<object>`。
- 只读工具使用明确动作：`zentao_get_bug`、`zentao_list_bugs`、`zentao_list_my_work`、`zentao_get_workflow_guide`。
- 写工具必须表达动作：`zentao_add_bug_comment`、`zentao_assign_bug`、`zentao_resolve_bug`。
- Bug 状态场景工具可使用更精确动作：`zentao_confirm_bug`、`zentao_resolve_bug`。
- 禁止新增没有边界的泛化写工具。
- 输出必须是 JSON 文本，结构为：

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

错误码使用稳定的大写字符串，例如：

- `ZENTAO_BASE_URL_MISSING`
- `ZENTAO_CREDENTIALS_MISSING`
- `ZENTAO_HTTP_ERROR`
- `ZENTAO_REST_WRITE_FORBIDDEN`
- `API_ROUTE_NOT_FOUND`
- `API_ROUTE_NOT_IMPLEMENTED`

## 8. API 调用规范

- REST v1 请求基路径固定为 `/api.php/v1`。
- 认证优先使用 `ZENTAO_TOKEN`，否则用 `ZENTAO_ACCOUNT` 和 `ZENTAO_PASSWORD` 调用 `POST /tokens` 换取 token。
- 后续请求使用 `Token` 请求头。
- `zentao_call_api` 覆盖全部已实现 REST v1 route。
- `dryRun=true` 永远只返回请求摘要，不访问禅道写接口。
- `ZENTAO_ALLOW_ALL_REST_WRITE=false` 时，`zentao_call_api` 只允许 `GET` 和 `POST /tokens` 真实执行。
- `ZENTAO_ALLOW_ALL_REST_WRITE=true` 时，允许 POST/PUT/DELETE 真实执行；仅用于受控内网测试环境，真实值不写入已提交文件。
- 业务快捷工具必须优先走已确认 entry，不调用 catalog 中 `missing_entry` 的路由。

## 9. 写操作规范

- 写操作默认 `dryRun=true` 或默认拒绝；受控内网测试可在本地 `.env` 中通过 `ZENTAO_ALLOW_ALL_REST_WRITE=true` 执行通用 REST v1 写入。
- 每类写操作必须有独立环境变量开关：
  - `ZENTAO_ALLOW_WRITE_COMMENT`
  - `ZENTAO_ALLOW_ASSIGN_BUG`
  - `ZENTAO_ALLOW_CONFIRM_BUG`
  - `ZENTAO_ALLOW_RESOLVE_BUG`
  - `ZENTAO_ALLOW_CLOSE_BUG`
- 开关未启用时，真实写入必须返回错误，不能静默降级为成功。
- 写操作返回内容必须包含请求摘要和目标对象 ID。
- 评论回写必须包含修复分支、修改摘要、验证命令和结果。
- 当前源码 catalog 中 `/comments` 缺少 entry，独立评论保持 dry-run，不走 legacy 替代。

## 10. 安全规范

- 不把生产、个人或其他非测试环境的禅道账号、密码、token、真实附件、Cookie 或会话信息写入仓库。
- `.env` 和 `.env.*` 默认忽略，只允许提交 `.env.example`。
- 真实联调环境地址、账号、密码只写入本地 `.env` 或仓库根目录 `SENSITIVE.local.md`；文档与 `.env.example` 只保留占位符。
- stdio MCP 附件只能写入 `ZENTAO_ATTACHMENT_DIR`，默认位于系统临时目录的 `zentao-bugfix-mcp` 子目录。
- HTTP MCP 附件下载不能默认写入容器本地路径；应返回短期 `downloadUrl`，由 `GET /files/download?token=...` 实时代理 stream 给客户端。
- 附件文件名必须清理，防止路径穿越和响应头注入。
- 如果配置了 `ZENTAO_ALLOWED_PRODUCTS`、`ZENTAO_ALLOWED_PROJECTS` 或 `ZENTAO_ALLOWED_EXECUTIONS`，对应读取工具必须校验 allowlist。
- 不默认关闭 Bug、不默认解决 Bug、不默认指派 Bug。

## 11. 文档同步规范

修改代码时按影响同步文档：

| 改动 | 必须同步 |
| --- | --- |
| 新增/删除/改名 tool | `README.md`、`docs/TOOL_CONTRACT.md`、必要时更新 `task/` 当前任务文档 |
| 改变输入、输出、错误码 | `docs/TOOL_CONTRACT.md` |
| 改变安全边界或环境变量 | `README.md`、`docs/REQUIREMENTS.md`、`AGENTS.md` |
| 改变 API 准入或 catalog 生成方式 | `docs/REQUIREMENTS.md`、`docs/ZENTAO_API_V1.md` |
| 改变开发流程 | `docs/DEVELOPMENT.md`、`AGENTS.md` |

## 12. 验证规范

- 安装前端和测试依赖用 `pnpm install --frozen-lockfile`。修改后端时运行 `cargo fmt --all --check`、`pnpm typecheck` 和 `pnpm build:mcp`。有 Clippy 时运行 `cargo clippy --workspace --all-targets --locked -- -D warnings`。
- `pnpm test` 使用隔离配置运行 Rust 单测和客户端集成测试。`pnpm smoke:mcp` 检查 Release 产物的工具定义和离线指南。连接已启动的独立 HTTP 测试服务用 `pnpm smoke:mcp-http`。
- `pnpm test:e2e` 需要 Playwright Chromium，并占用本机 4321 和 51739 端口。测试调试台、在线后台和 Rust 服务，仅模拟禅道上游。修改 Web 时另运行相应的 `pnpm build:web` 或 `pnpm build:admin-web`。
- 真实联调先检查只读工具、写开关和 dry-run。真实写入须另有明确授权，禁止将真实响应作为测试样本。

## 13. 发布规范

自动发布只使用 GitHub Releases 和 GHCR。`pnpm pack:stdio` 仅用于本地安装，打包版本取自根 `package.json`。HTTP 发布前运行 `pnpm build:mcp-http`、`pnpm build:admin-web` 并验证容器。见[部署说明](DEPLOYMENT.md)。

修改自动发布逻辑时，运行 `node --test tests/release.test.mjs`、`actionlint .github/workflows/release.yml` 和 `shellcheck scripts/ci/*.sh`。使用[手动预演](DEPLOYMENT.md#5-github-actions-自动发布)验证真实 runner 和产物组合。
