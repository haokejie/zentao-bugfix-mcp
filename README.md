# zentao-bugfix-mcp

中文 | [English](README.en.md)

面向“AI 读取禅道 Bug 并辅助修复代码”的 MCP Server。

一个 Rust 程序提供本地 stdio、在线 Streamable HTTP 和调试 API。两种 MCP 传输共用同一套 11 个工具和权限检查。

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
| `zentao_download_file` | 下载附件到本地目录或返回短期链接 | 只读 |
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
- 附件只写入 `ZENTAO_ATTACHMENT_DIR`，默认为系统临时目录下的 `zentao-bugfix-mcp`。

## 快速开始

从 [GitHub Releases](https://github.com/haokejie/zentao-bugfix-mcp/releases) 下载对应平台的压缩包并解压，或用 Rust 1.95 及以上版本自行构建。二进制文件已内置 catalog 和工作流指南，直接启动无需 Node.js 或 npm。

```bash
cargo build --release --locked
./target/release/zentao-bugfix-mcp --version
```

在 MCP 客户端中将启动命令指向二进制的绝对路径。原来使用 npx 时，清空其参数，沿用原连接名和私有环境变量。不要把真实凭据写进共享配置。

```json
{
  "mcpServers": {
    "zenTao-mcp": {
      "command": "/absolute/path/to/zentao-bugfix-mcp",
      "args": [],
      "env": {
        "ZENTAO_BASE_URL": "https://zentao.example.com",
        "ZENTAO_TOKEN": "<token>"
      }
    }
  }
}
```

## 运行方式

| 命令 | 用途 |
| --- | --- |
| `zentao-bugfix-mcp stdio` | 默认模式，每个连接一个进程。输入结束后退出，附件写入本地目录 |
| `zentao-bugfix-mcp http` | 多个客户端共用服务，默认监听 `127.0.0.1:4333`。MCP 位于 `/mcp`，管理后台位于 `/`，附件使用一次性下载链接 |
| `zentao-bugfix-mcp debug` | 本地调试台 API，默认监听 `127.0.0.1:4321` |

开发前端、运行客户端测试或打包时需要 Node.js 和 pnpm 10.33.0。先执行 `pnpm install --frozen-lockfile`。在线后台用 `pnpm build:admin-web` 构建后启动 HTTP 服务。本地调试时另开终端运行 `pnpm dev:web`。

## 环境变量

程序从父进程读取环境变量，不自动加载 `.env`。可以通过 MCP 宿主配置私有值，或在启动服务时注入。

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

## 测试和分发

运行 `pnpm test` 和 `pnpm test:e2e`。需要本地安装包时可运行 `pnpm pack:stdio`。`pnpm docker:build:mcp-http` 构建 HTTP 镜像。完整操作见[发布与部署](docs/DEPLOYMENT.md)。

[GitHub Actions 自动发布](docs/DEPLOYMENT.md#5-github-actions-自动发布)在新建版本标签时将五个平台的原生程序和校验文件上传到 GitHub Releases，将双架构 HTTP 镜像推送到 GHCR。手动运行只做构建验证。

## 文档

- [docs/INDEX.md](docs/INDEX.md)：文档索引和阅读顺序
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)：基于 `api.php/v1` 的需求边界和验收标准
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)：MCP 开发规范、源码阅读要求和验证流程
- [docs/TOOL_CONTRACT.md](docs/TOOL_CONTRACT.md)：当前 MCP 工具契约
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)：原生程序与 HTTP MCP 容器部署说明
- [docs/ZENTAO_API_V1.md](docs/ZENTAO_API_V1.md)：从禅道 22.1 源码提取的 REST v1 接口目录
- [apps/zentao-fix-bug/SKILL.md](apps/zentao-fix-bug/SKILL.md)：可选安装的 Codex skill；MCP 也内置同源 workflow guide

[Rust 重构与验证记录](task/P14_RUST_BACKEND_PLAN.md)

## REST v1 Catalog 自动生成

`data/zentao-api-v1-catalog.json` 和 `docs/ZENTAO_API_V1.md` 都由脚本自动生成，数据来源是禅道源码：

- 路由表：`config/apiv1.php`
- entry 实现：`api/v1/entries/*.php`
- 源码根目录：执行生成器时通过命令参数或 `ZENTAO_SOURCE_ROOT` 提供，不保存在仓库中。

生成结果会包含 route、method、entry、字段、必填字段、path params，以及从源码推断的 `summary`、`pathParamDetails`、`queryParamDetails`、`bodyFieldDetails`、`controllerCalls`、`modelCalls`、`responseShape`、`writeEffect` 和 `usageHints`。这些信息供 `zentao_search_api`、`zentao_call_api`、Debug HTTP 和 REST Explorer 使用，帮助 AI 判断接口用途、参数来源和返回结构。

不要手工修改生成出来的 JSON 或 `docs/ZENTAO_API_V1.md`。如需补全接口说明，优先修改 `scripts/extract-zentao-api-v1.mjs`，然后按以下方式重新生成。

生成器不内置本机源码路径，必须通过命令参数或环境变量指定。命令参数优先于 `ZENTAO_SOURCE_ROOT`。

单次执行时直接传入源码目录：

```bash
node scripts/extract-zentao-api-v1.mjs "/absolute/path/to/zentaopms"
```

需要连续执行时可设置环境变量：

```bash
export ZENTAO_SOURCE_ROOT="/absolute/path/to/zentaopms"
node scripts/extract-zentao-api-v1.mjs
```

真实绝对路径仅用于读取源码，不会写入 catalog 或生成文档。为避免泄露本机目录，生成物中的 `sourceRoot` 固定使用脱敏标识 `<zentao-source-root>`；本项目维护者的实际路径只记录在已忽略的 `.codex/project-conventions.md` 中。
