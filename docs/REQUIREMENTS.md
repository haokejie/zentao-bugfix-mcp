# 需求文档：禅道 Bug 修复 MCP

## 1. 背景

当前禅道实例为开源版 22.1，REST API 对外开放基路径已从源码确认为 `api.php/v1`。完整地址形态为 `{禅道站点根路径}/api.php/v1`；如果禅道部署在子目录，站点根路径需要包含该 `webRoot`。源码位于：

```text
/Users/zoujunkun/githubwork/zentaopms-zentaopms_22.1_20260413
```

当前联调测试环境：

- 真实地址、账号、密码保存在仓库根目录 `SENSITIVE.local.md`；该文件不提交。
- 文档和示例只保留占位符；本地 `.env` 可按需设置真实联调值。
- 测试环境可用于浏览器登录、API 调试和功能验证；需要真实写入时，只在本地 `.env` 中显式设置 `ZENTAO_ALLOW_ALL_REST_WRITE=true`。

确认依据：

- `www/api.php` 是禅道 API 入口文件，会从请求 URI 中截取 `api.php` 后面的路径，并解析出 API 版本号。
- `framework/api/router.class.php` 在 `apiVersion == 'v1'` 时加载 `config/apiv1.php`，并按 route 分发到 entry。
- `config/apiv1.php` 定义 REST v1 路由，例如 `/tokens`、`/products/:id/bugs`、`/projects/:id/bugs`、`/executions/:id/bugs`、`/bugs/:id`。
- `framework/api/router.class.php` 的 v1 分发逻辑会加载 `api/v1/entries/{entry}.php` 并调用对应 HTTP method。
- `module/dev/ui/restapi.html.php`、`module/upgrade/model.php` 和 `module/api/test/model/createdemodata.php` 中也使用 `commonModel::getSysURL() . webRoot . 'api.php/v1'` 作为 v1 API 基地址。

本项目不以 `dev/api` 页面渲染结果作为唯一依据。页面展示的接口文档来自 `db/api/16.0/*` 演示数据，可能和真实路由存在差异；真实可调用接口以源码中的 `config/apiv1.php` 和 `api/v1/entries/*.php` 为准。

开发 MCP 时必须阅读禅道源码。涉及路由、参数、返回字段、权限、附件、评论或写操作行为时，应先对照 `/Users/zoujunkun/githubwork/zentaopms-zentaopms_22.1_20260413` 下的实际 PHP 实现，再修改本项目代码或工具契约。禅道源码项目只允许阅读、检索和本地验证，不允许修改、格式化、重构、提交或写入任何文件。

## 2. 目标

- 让 AI 能通过 MCP 安全读取禅道 Bug。
- 让 AI 能通过通用 `zentao_call_api` 调用源码 `config/apiv1.php` 中全部已实现 REST v1 route。
- 让 AI 能获取 Bug 详情、操作历史、附件、关联产品/项目/执行信息。
- 让 AI 在本地代码仓库中定位、修复、验证 Bug。
- 让 AI 将修复过程、分支、验证结果回写到禅道。
- 控制 MCP 工具数量，避免把大量 API schema 注入上下文。

## 3. 非目标

- 不把 `api.php/v1` 的每个 REST 路由都注册成独立 MCP tool；全量能力通过 catalog-driven 通用调用提供。
- 不默认自动关闭 Bug。
- 不默认自动合并代码或推送远端。
- 不修改禅道服务源码。
- 不保存生产、个人或其他非测试环境的禅道账号密码到仓库。
- 不把附件下载到业务代码仓库。
- 不用页面爬虫代替 REST API。

## 4. API 准入规则

只接入以下来源确认过的 REST API：

1. `config/apiv1.php` 中存在路由定义。
2. `api/v1/entries/{entry}.php` 中存在对应 entry 类文件。
3. entry 文件中存在对应 HTTP 方法函数：`get`、`post`、`put`、`delete`。

例外处理：

- `POST /tokens` 使用 `baseEntry`，不需要登录，用于获取 token。
- `config/apiv1.php` 中有 route 但 entry 文件不存在的接口，标记为 `missing_entry`，MCP 不直接调用。
- `db/api/16.0/api` 仅作为文案和参数说明参考，不作为可调用性依据。

## 5. MCP 工具策略

为了降低上下文占用，MCP 只暴露少量稳定工具：

| 工具 | 用途 | 当前状态 |
| --- | --- | --- |
| `zentao_health_check` | 检查 base URL、token、版本和权限开关 | 已实现 |
| `zentao_get_workflow_guide` | 按模块读取内置 Bug 修复工作流指南，避免只安装 MCP 时还必须配置 skill | 已实现 |
| `zentao_search_api` | 查询本地 API catalog，不访问禅道 | 已实现 |
| `zentao_call_api` | 调用 catalog 中已登记的 REST API | 已实现 |
| `zentao_list_bugs` | 获取产品/项目/执行维度 Bug 列表 | 已实现 |
| `zentao_list_my_work` | 获取当前登录用户“我的工作”列表，默认查询指派给我的 Bug，不需要产品 ID | 已实现 |
| `zentao_get_bug` | 获取 Bug 详情、历史、关联信息 | 已实现 |
| `zentao_download_file` | 获取附件；stdio 返回本地路径，HTTP MCP 返回短期下载 URL | 已实现 |
| `zentao_add_bug_comment` | 准备评论 dry-run；当前 `/comments` 缺 entry，不做 legacy 替代 | 已实现 |
| `zentao_confirm_bug` | 确认 Bug 的独立场景工具 | 已实现 |
| `zentao_assign_bug` | 指派 Bug 的独立场景工具 | 暂不注册，先通过 `zentao_call_api` 调用已实现 REST v1 route |
| `zentao_resolve_bug` | 解决 Bug 的独立场景工具 | 已实现 |

说明：

- `zentao_search_api` 和 `zentao_call_api` 解决“全接口可用”的问题，覆盖全部已实现 REST v1 route。
- `zentao_get_workflow_guide` 解决“只安装 MCP 时仍能按需载入工作流和 API 使用规则”的问题；它不替代 catalog。
- Bug 场景保留快捷工具，减少 AI 每次都理解底层 REST 细节；`zentao_list_my_work` 用于当前登录用户视角，`zentao_list_bugs` 用于产品、项目、执行视角。
- 当前内网测试环境允许用 `ZENTAO_ALLOW_ALL_REST_WRITE=true` 打开通用 REST 写入；其他环境默认关闭。

## 6. 功能需求

### M1：只读接入

- 支持 `POST /tokens` 获取 token。
- 后续请求通过 `Token` 请求头认证。
- 支持读取产品 Bug：`GET /products/:id/bugs`。
- 支持读取项目 Bug：`GET /projects/:id/bugs`。
- 支持读取执行 Bug：`GET /executions/:id/bugs`。
- 支持读取当前用户工作台 Bug：`GET /user?fields=bug&type=assignedTo`，不需要产品 ID。
- 支持读取 Bug 详情：`GET /bugs/:id`。
- 支持读取附件文件：stdio MCP 写入 `ZENTAO_ATTACHMENT_DIR` 并返回 `localPath`；HTTP MCP 返回短期 `downloadUrl`，通过 `/files/download?token=...` 实时代理 stream。
- 支持本地 API catalog 搜索。

### M2：安全回写

- 独立评论工具只支持 dry-run；当前源码 `/comments` 缺少 entry，不走 `action/comment` 或其他 legacy 替代。
- 如 REST v1 动作接口本身支持 comment/备注字段，可通过 `zentao_call_api` 调用对应已实现 route。
- 支持指派 Bug：`POST /bugs/:id/assign`。
- 所有写操作支持 `dryRun`。
- 所有写操作必须记录请求摘要和返回状态。

### M3：修复闭环

- 支持读取 Bug 后生成修复任务上下文。
- 支持约定分支名：`bugfix/zentao-{bugId}-{slug}`。
- 支持回写修复报告，内容包含：
  - Bug ID
  - 本地仓库路径
  - 分支名
  - 修改摘要
  - 验证命令和结果
  - 未完成项或风险
- 支持解决 Bug：`POST /bugs/:id/resolve`，默认关闭。

## 7. 安全需求

环境变量：

```bash
ZENTAO_BASE_URL="http://<zentao-host>"
ZENTAO_ACCOUNT="<zentao-account>"
ZENTAO_PASSWORD="<zentao-password>"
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
```

规则：

- `dryRun=true` 永远不访问真实写接口。
- `ZENTAO_ALLOW_ALL_REST_WRITE=false` 时，`zentao_call_api` 只允许 `GET` 和 `POST /tokens` 真实执行。
- `ZENTAO_ALLOW_ALL_REST_WRITE=true` 时，允许 catalog 中已实现 route 的 POST/PUT/DELETE 真实执行；仅用于受控内网测试环境，真实值不写入已提交文件。
- `POST /bugs/:id/close` 等写接口通过 `zentao_call_api` 执行时受 `ZENTAO_ALLOW_ALL_REST_WRITE` 控制；独立场景 tool 仍需对应专用开关。
- stdio MCP 附件目录必须在配置目录内，不能写入代码仓库；HTTP MCP 附件下载默认不落盘到容器，短期下载 token 一次性使用，默认 10 分钟过期。
- 每次只处理一个 Bug。

## 8. 验收标准

M1 完成标准：

- 能从 catalog 搜索到 `/tokens`、`/products/:id/bugs`、`/bugs/:id`。
- 能用账号密码换 token。
- 能读取一个产品的 Bug 列表。
- 能读取当前登录用户“指派给我的 Bug”列表，且不需要产品 ID。
- 能读取一个 Bug 详情和 actions。
- MCP 暴露工具保持少量，通用 REST v1 能力由 `zentao_call_api` 承载。

M2 完成标准：

- 关闭 `ZENTAO_ALLOW_ALL_REST_WRITE` 时通用写操作被拒绝。
- 独立评论工具在当前 catalog 下保持 dry-run；缺少 `/comments` entry 时不进行真实写入。
- `dryRun=true` 时不访问写接口。
- 回写失败时不修改 Bug 状态。

M3 完成标准：

- AI 能基于一个 Bug 生成分支、修复代码、运行验证。
- 修复报告能回写禅道。
- `resolve` 需要显式开启，且必须包含验证结果。

## 9. 当前风险

- REST v1 路由中 `/comments` 在当前源码包没有 `api/v1/entries/comments.php`，独立评论保持 dry-run，不走 legacy 替代。
- `db/api/16.0/api` 文档数据有部分路径与 `config/apiv1.php` 不一致，不能作为调用依据。
- 不同禅道部署可能有二开或扩展，catalog 需要允许基于源码重新生成。
