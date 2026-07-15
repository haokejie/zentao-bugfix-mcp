# zentao-bugfix-mcp

中文 | [English](README.en.md)

面向“AI 读取禅道 Bug 并辅助修复代码”的 MCP Server。

项目采用 TypeScript、`tsup` 和 `pnpm workspace` 组织为多个应用与共享包，让 Codex、Cursor、Claude Code 等客户端安全读取禅道 Bug、下载附件，并通过显式开关执行受控回写。

## API 基路径

已从禅道 22.1 源码确认 REST v1 对外基路径为：

```text
${ZENTAO_BASE_URL}/api.php/v1
```

如果禅道部署在子目录，`ZENTAO_BASE_URL` 需要配置为包含该 `webRoot` 的站点根路径。

依据是禅道源码中的 `www/api.php`、`framework/api/router.class.php`、`config/apiv1.php` 和 `api/v1/entries/*.php`。开发或调整 MCP tool 时，必须在本机准备禅道 22.1 源码，并通过命令参数或 `ZENTAO_SOURCE_ROOT` 指定其目录，具体用法见“REST v1 Catalog 自动生成”。该源码目录只允许阅读、检索和本地验证，不允许修改、格式化、重构、提交或写入任何文件。

## 当前能力

已注册 MCP tools：

| Tool | 说明 | 默认权限 |
| --- | --- | --- |
| `zentao_health_check` | 检查配置、catalog、认证能力和写操作开关 | 只读 |
| `zentao_get_workflow_guide` | 按模块读取内置 Bug 修复与 REST v1 调用指南 | 只读 |
| `zentao_search_api` | 查询本地 REST v1 catalog，不访问禅道服务 | 只读 |
| `zentao_call_api` | 调用 catalog 中已登记的全部已实现 REST v1 API | GET 默认可用，写入需开关 |
| `zentao_list_bugs` | 按产品、项目或执行维度读取 Bug 列表 | 只读 |
| `zentao_list_my_work` | 读取当前登录用户“我的工作”列表，默认返回指派给我的 Bug | 只读 |
| `zentao_get_bug` | 读取单个 Bug 详情 | 只读 |
| `zentao_download_file` | 下载禅道附件到临时目录 | 只读 |
| `zentao_add_bug_comment` | 准备 Bug 评论回写，当前默认 dry-run | 写入需开关 |
| `zentao_confirm_bug` | 确认 Bug，封装 REST v1 confirm 动作 | 默认 dry-run，真实写入需开关 |
| `zentao_resolve_bug` | 解决 Bug，封装 REST v1 resolve 动作 | 默认 dry-run，真实写入需开关 |

说明：

- `zentao_call_api` 覆盖源码 catalog 中 135 条已实现 REST v1 route；7 条缺 entry 的 route 只登记并返回 `API_ROUTE_NOT_IMPLEMENTED`。
- `zentao_get_workflow_guide` 让只安装 MCP 的客户端也能按需载入工作流、API catalog 使用、Bug、附件和写操作规则。
- `zentao_list_my_work` 走 REST v1 `/user?fields=...`，无需产品、项目或执行 ID；`zentao_list_bugs` 仍用于明确 scope 的 Bug 列表。
- `dryRun=true` 永远只返回请求摘要，不访问禅道写接口。
- `zentao_confirm_bug` 真实写入需要 `ZENTAO_ALLOW_CONFIRM_BUG=true`；`zentao_resolve_bug` 真实写入需要 `ZENTAO_ALLOW_RESOLVE_BUG=true`。
- 受控内网测试可通过运行环境设置 `ZENTAO_ALLOW_ALL_REST_WRITE=true` 执行真实 POST/PUT/DELETE；提交示例默认关闭。
- 当前 REST v1 catalog 中 `/comments` 缺少 entry，独立评论保持 dry-run，不走 legacy 替代。
- 附件只写入 `ZENTAO_ATTACHMENT_DIR`，默认 `/tmp/zentao-bugfix-mcp`。

## 运行入口和协议边界

- 正式本地 MCP Server 使用 `stdio` 调用方式，对应应用是 `apps/mcp-stdio`，命令为 `pnpm start:mcp` 或 `pnpm start:stdio`。AI 客户端通过 MCP JSON-RPC over stdio 调用上面的 tools。
- 在线 MCP Server 使用标准 Streamable HTTP，对应应用是 `apps/mcp-http`，默认入口为 `http://127.0.0.1:4333/mcp`，命令为 `pnpm start:mcp-http`。
- Debug HTTP 只用于本地开发、接口调试和 Vue 调试台，对应应用是 `apps/debug-api`，命令为 `pnpm dev:http` 或 `pnpm start:http`。它复用同一套 `ZentaoService`，但不是 MCP 协议入口。
- Vue/Vite 前端只调用本地 Debug HTTP，例如 `GET /api/catalog/search`、`POST /api/rest/call`，不直接访问禅道，也不保存禅道 token 或密码。
- 在线后台管理使用独立 Vue/Vite/Naive UI 应用，开发入口为 `pnpm dev:admin-web`，用于配置禅道连接和查看请求日志。
- Codex skill app 位于 `apps/zentao-fix-bug`，其模块 Markdown 同步生成到 `packages/zentao-core/data/workflow-guides.json`，供 `zentao_get_workflow_guide` 使用。

## 安装与开发

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
```

MCP 开发监听：

```bash
pnpm dev:mcp
```

Web 前端开发：

```bash
pnpm dev:web
```

Debug HTTP 服务：

```bash
pnpm dev:http
```

MCP 本地启动：

```bash
pnpm build:mcp
pnpm start:mcp
```

MCP CLI 入口：

```bash
pnpm build:stdio
node apps/mcp-stdio/bin/zentao-bugfix-mcp.js
```

Debug HTTP CLI 入口：

```bash
pnpm build:debug-api
node apps/debug-api/bin/zentao-bugfix-debug.js
```

在线 MCP HTTP CLI 入口：

```bash
pnpm build:mcp-http
node apps/mcp-http/bin/zentao-bugfix-mcp-http.js
```

Web 前端打包：

```bash
pnpm build:web
```

后台管理前端打包：

```bash
pnpm build:admin-web
```

HTTP MCP 容器本地打包：

```bash
pnpm docker:build:mcp-http
pnpm docker:run:mcp-http
```

## 环境变量

服务只读取 `process.env`，不会自动加载 `.env`。可以在 MCP 客户端的 `env` 配置中传入变量，或参考 `apps/mcp-stdio/.env.example` 创建本地 `.env` 后使用 Node.js 20+ 的 `--env-file`：

```bash
node --env-file=.env apps/mcp-stdio/bin/zentao-bugfix-mcp.js
```

可用变量示例：

```bash
ZENTAO_BASE_URL="https://zentao.example.com"
ZENTAO_ACCOUNT="your-account"
ZENTAO_PASSWORD="your-password"
ZENTAO_TOKEN=""

ZENTAO_ALLOWED_PRODUCTS=""
ZENTAO_ALLOWED_PROJECTS=""
ZENTAO_ALLOWED_EXECUTIONS=""

ZENTAO_ALLOW_WRITE_COMMENT="false"
ZENTAO_ALLOW_ASSIGN_BUG="false"
ZENTAO_ALLOW_CONFIRM_BUG="false"
ZENTAO_ALLOW_RESOLVE_BUG="false"
ZENTAO_ALLOW_CLOSE_BUG="false"
ZENTAO_ALLOW_ALL_REST_WRITE="false"

ZENTAO_ATTACHMENT_DIR="/tmp/zentao-bugfix-mcp"

ZENTAO_MCP_HTTP_HOST="127.0.0.1"
ZENTAO_MCP_HTTP_PORT="4333"
ZENTAO_MCP_HTTP_PATH="/mcp"
ZENTAO_MCP_HTTP_AUTH_TOKEN=""
ZENTAO_MCP_ALLOWED_ORIGINS=""
ZENTAO_MCP_FILE_DOWNLOAD_TOKEN_TTL_SECONDS="600"

ZENTAO_DATA_DIR="/tmp/zentao-bugfix-mcp-data"
ZENTAO_CONFIG_SECRET=""
ZENTAO_ADMIN_PASSWORD=""
ZENTAO_ADMIN_TOKEN=""
```

认证规则：

- 优先使用 `ZENTAO_TOKEN`。
- 未提供 token 时，使用 `ZENTAO_ACCOUNT` 和 `ZENTAO_PASSWORD` 调用 `POST /api.php/v1/tokens` 换取 token。
- 真实联调地址、账号、密码只写入已忽略的本地配置；不得写入 README、示例、日志或提交文件。
- 受控内网测试允许临时开启 `ZENTAO_ALLOW_ALL_REST_WRITE=true`；生产、个人或其他环境不应开启。

## stdio npm 发布

stdio MCP npm 包名为 `zentao-bugfix-mcp`，对应 workspace 目录是 `apps/mcp-stdio`，CLI 命令同名为 `zentao-bugfix-mcp`。

发布前从仓库根目录执行：

```bash
pnpm typecheck
pnpm pack:stdio
```

`pnpm pack:stdio` 会自动执行 stdio 包的 `prepack`，先构建并运行 smoke，再把 tarball 输出到 `release/`。后续命令可从包配置读取版本号，避免手工修改文件名：

```bash
PACKAGE_VERSION="$(node -p "require('./apps/mcp-stdio/package.json').version")"
TARBALL="./release/zentao-bugfix-mcp-${PACKAGE_VERSION}.tgz"
```

正式发布前建议先 dry-run：

```bash
npm publish "$TARBALL" --dry-run
```

确认无误后发布：

```bash
npm publish "$TARBALL"
```

发布后验证：

```bash
npm view zentao-bugfix-mcp version
npm install -g zentao-bugfix-mcp
zentao-bugfix-mcp
```

如果 npm 返回版本已存在，需要先提升 `apps/mcp-stdio/package.json` 的 `version`，再重新执行 `pnpm pack:stdio` 和 `npm publish`。

## MCP 配置示例

推荐先通过 npm 安装 stdio MCP 包：

```bash
npm install -g zentao-bugfix-mcp
```

AI 客户端配置，全局安装后可直接调用 bin：

```json
{
  "mcpServers": {
    "zentao-bugfix": {
      "command": "zentao-bugfix-mcp",
      "env": {
        "ZENTAO_BASE_URL": "https://zentao.example.com",
        "ZENTAO_ACCOUNT": "your-account",
        "ZENTAO_PASSWORD": "your-password",
        "ZENTAO_TOKEN": "",
        "ZENTAO_ALLOW_ALL_REST_WRITE": "false"
      }
    }
  }
}
```

部分客户端（如 ccs）需要显式声明 `type: "stdio"`，并通过 `npx` 启动：

```json
{
  "mcpServers": {
    "zentao-bugfix": {
      "type": "stdio",
      "command": "npx",
      "args": ["zentao-bugfix-mcp"],
      "env": {
        "ZENTAO_BASE_URL": "https://zentao.example.com",
        "ZENTAO_ACCOUNT": "your-account",
        "ZENTAO_PASSWORD": "your-password",
        "ZENTAO_TOKEN": "",
        "ZENTAO_ALLOW_ALL_REST_WRITE": "false"
      }
    }
  }
}
```

说明：上面的示例默认关闭 `zentao_call_api` 的非 GET 真实调用能力。未设置 `ZENTAO_ALLOW_ALL_REST_WRITE=true` 时，`zentao_call_api` 只能真实执行 `GET` 和认证用的 `POST /tokens`；其他 `POST`、`PUT`、`PATCH`、`DELETE` 会返回 `ZENTAO_REST_WRITE_FORBIDDEN`。受控内网测试需要真实写入时，通过 MCP 客户端 `env` 或 `node --env-file=.env` 显式开启。

如果还没有发布到 npm，也可以在仓库根目录安装本地 release 包：

```bash
PACKAGE_VERSION="$(node -p "require('./apps/mcp-stdio/package.json').version")"
npm install -g "$PWD/release/zentao-bugfix-mcp-${PACKAGE_VERSION}.tgz"
```

本地源码开发时可以直接指向仓库内 CLI，使用前先执行：

```bash
pnpm build:stdio
```

```json
{
  "mcpServers": {
    "zentao-bugfix": {
      "command": "node",
      "args": ["/absolute/path/to/zentao-bugfix-mcp/apps/mcp-stdio/bin/zentao-bugfix-mcp.js"],
      "env": {
        "ZENTAO_BASE_URL": "https://zentao.example.com",
        "ZENTAO_ACCOUNT": "your-account",
        "ZENTAO_PASSWORD": "your-password",
        "ZENTAO_TOKEN": "",
        "ZENTAO_ALLOW_ALL_REST_WRITE": "false"
      }
    }
  }
}
```

## 文档

- [docs/INDEX.md](docs/INDEX.md)：文档索引和阅读顺序
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)：基于 `api.php/v1` 的需求边界和验收标准
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)：MCP 开发规范、源码阅读要求和验证流程
- [docs/TOOL_CONTRACT.md](docs/TOOL_CONTRACT.md)：当前 MCP 工具契约
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)：stdio npm 与 HTTP MCP 容器部署说明
- [docs/ZENTAO_API_V1.md](docs/ZENTAO_API_V1.md)：从禅道 22.1 源码提取的 REST v1 接口目录
- [apps/zentao-fix-bug/SKILL.md](apps/zentao-fix-bug/SKILL.md)：可选安装的 Codex skill；MCP 也内置同源 workflow guide

## 任务规划

- [task/README.md](task/README.md)：开发任务规划入口
- [task/PUBLISH_DEPLOYMENT_PLAN.md](task/PUBLISH_DEPLOYMENT_PLAN.md)：当前多应用拆分、stdio npm、HTTP MCP 容器发布任务
- [task/HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md](task/HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md)：HTTP MCP 附件下载短期 URL 和流式代理任务

历史任务文档的有效性以 [task/README.md](task/README.md) 中的状态表为准。

## REST v1 Catalog 自动生成

`packages/zentao-core/data/zentao-api-v1-catalog.json` 和 `docs/ZENTAO_API_V1.md` 都由脚本自动生成，数据来源是禅道源码：

- 路由表：`config/apiv1.php`
- entry 实现：`api/v1/entries/*.php`
- 源码根目录：执行生成器时通过命令参数或 `ZENTAO_SOURCE_ROOT` 提供，不保存在仓库中。

生成结果会包含 route、method、entry、字段、必填字段、path params，以及从源码推断的 `summary`、`pathParamDetails`、`queryParamDetails`、`bodyFieldDetails`、`controllerCalls`、`modelCalls`、`responseShape`、`writeEffect` 和 `usageHints`。这些信息供 `zentao_search_api`、`zentao_call_api`、Debug HTTP 和 REST Explorer 使用，帮助 AI 判断接口用途、参数来源和返回结构。

不要手工修改生成出来的 JSON 或 `docs/ZENTAO_API_V1.md`。如需补全接口说明，优先修改 `packages/zentao-core/scripts/extract-zentao-api-v1.mjs`，然后按以下方式重新生成。

生成器不内置本机源码路径，必须通过命令参数或环境变量指定。命令参数优先于 `ZENTAO_SOURCE_ROOT`。

单次执行时直接传入源码目录：

```bash
node packages/zentao-core/scripts/extract-zentao-api-v1.mjs "/absolute/path/to/zentaopms"
```

需要连续执行时可设置环境变量：

```bash
export ZENTAO_SOURCE_ROOT="/absolute/path/to/zentaopms"
node packages/zentao-core/scripts/extract-zentao-api-v1.mjs
```

真实绝对路径仅用于读取源码，不会写入 catalog 或生成文档。为避免泄露本机目录，生成物中的 `sourceRoot` 固定使用脱敏标识 `<zentao-source-root>`；本项目维护者的实际路径只记录在已忽略的 `.codex/project-conventions.md` 中。
