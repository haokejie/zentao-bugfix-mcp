# 项目执行规范

## 项目定位

本项目是禅道 Bug 修复工作流 MCP Server。MCP 负责访问禅道、归一化 Bug 数据、下载附件和安全回写；代码定位、修改、验证、提交由调用方 Agent 在目标业务仓库中完成。

## 关联源码

- 禅道 22.1 源码项目位置：`/Users/zoujunkun/githubwork/zentaopms-zentaopms_22.1_20260413`。
- 开发 MCP tool、调整请求参数、判断返回字段、确认权限和兼容行为前，必须阅读该源码目录中的实际实现。
- 禅道源码项目只允许阅读、检索和本地验证，不允许修改、格式化、重构、提交或写入任何文件。
- 分析 REST v1 路由、entry 实现、字段和兼容行为时，优先对照该源码目录，不只依赖已生成文档或接口页面。
- 当前源码确认的 REST v1 对外基路径为 `api.php/v1`；MCP 中完整请求路径按 `${ZENTAO_BASE_URL}/api.php/v1/...` 拼接。若禅道部署在子目录，`ZENTAO_BASE_URL` 应配置为包含该 `webRoot` 的站点根路径。
- 路径依据：
  - `www/api.php` 是 API 入口文件，会解析 `api.php` 后面的版本号。
  - `framework/api/router.class.php` 在 `apiVersion == 'v1'` 时加载 `config/apiv1.php`。
  - `config/apiv1.php` 定义 `/tokens`、`/products/:id/bugs`、`/bugs/:id` 等 REST v1 路由。
  - `api/v1/entries/*.php` 是 v1 路由对应的 entry 实现。
- API catalog 重新生成命令：

```bash
node packages/mcp/scripts/extract-zentao-api-v1.mjs /Users/zoujunkun/githubwork/zentaopms-zentaopms_22.1_20260413
```

## 联调测试环境

- 真实联调地址、账号、密码统一保存在仓库根目录 `SENSITIVE.local.md`；该文件已被 `.gitignore` 和 `.dockerignore` 忽略。
- 文档、部署示例和 `.env.example` 只能使用占位符，不写入真实测试地址、密码、token 或其他环境凭证。
- 该测试环境可用于浏览器登录、API 调试和功能验证；需要真实写入时，只在本地 `.env` 中显式设置 `ZENTAO_ALLOW_ALL_REST_WRITE=true`。

## 技术约定

- Runtime 使用 Node.js 20+。
- 语言使用 TypeScript，输出 ESM。
- 包管理器使用 `pnpm`。
- MCP 包位于 `packages/mcp`，打包使用 `tsup`，入口为 `packages/mcp/src/server.ts`，CLI 入口为 `packages/mcp/bin/cli.js`。
- Debug HTTP 服务位于 `packages/mcp/src/http/debug-server.ts`，默认监听 `127.0.0.1:4321`，只用于本地开发和前端调试。
- Web 前端位于 `apps/web`，使用 Vue 3 + Vite + TypeScript。
- MCP SDK 使用 `@modelcontextprotocol/sdk`。
- 参数校验使用 `zod`。

## 工具设计

- MCP tool 统一使用 `zentao_*` 前缀。
- 默认只读；通用 REST v1 写入必须开启 `ZENTAO_ALLOW_ALL_REST_WRITE`，场景写工具还必须有单独环境变量开关。
- `zentao_call_api` 覆盖 catalog 中 135 条已实现 REST v1 route，不允许绕过写操作开关；缺 entry 的 7 条 route 只登记为 `MISSING` 并返回 `API_ROUTE_NOT_IMPLEMENTED`。
- 附件只能写入 `ZENTAO_ATTACHMENT_DIR` 指定目录。
- 真实 API 以 `/Users/zoujunkun/githubwork/zentaopms-zentaopms_22.1_20260413` 源码、`packages/mcp/data/zentao-api-v1-catalog.json` 和 `docs/ZENTAO_API_V1.md` 为准，不以页面演示文档为准。

## 修改要求

- 修改工具行为前同步检查 `docs/REQUIREMENTS.md`、`docs/DEVELOPMENT.md`、`docs/TOOL_CONTRACT.md` 和 `packages/mcp/data/zentao-api-v1-catalog.json`。
- 涉及架构重构、Vue/Vite 前端、Debug HTTP 服务或阶段任务时，同步检查并更新 `task/` 目录。
- 不把生产、个人或其他非测试环境的禅道账号、密码、token 或真实附件写入仓库。
- 不默认关闭 Bug、不默认指派 Bug、不默认解决 Bug。
- 新增工具时同时更新 README 和工具契约文档。
- 完成代码改动后至少运行 `pnpm typecheck` 和相关构建命令；MCP 改动运行 `pnpm build:mcp`，Web 改动运行 `pnpm build:web`。
