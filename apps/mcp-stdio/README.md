# 禅道 Bug 修复 MCP stdio

中文 | [English](README.en.md)

`zentao-bugfix-mcp` 是面向 AI 辅助禅道 Bug 修复流程的本地 stdio MCP 包。它适用于 Codex、Cursor、Claude Code，以及所有能够启动子进程并通过 stdio 进行 MCP JSON-RPC 通信的 MCP 客户端。

当 AI 编码 Agent 需要读取禅道 Bug、查询从源码生成的 REST v1 API 元数据、下载附件，或执行受控 REST v1 调用时，使用这个包。实际的代码定位、文件修改、验证和提交仍然由调用方 Agent 在目标业务仓库中完成。

## 能力概览

- stdio Server 当前注册 11 个 MCP tools。
- 从禅道 22.1 源码 catalog 出 142 条 REST v1 route。
- 其中 135 条已实现 REST v1 route 可通过 `zentao_call_api` 调用。
- 7 条 route 明确标记为缺 entry，调用时返回 `API_ROUTE_NOT_IMPLEMENTED`。
- catalog 中包含 221 个 HTTP method entry：101 个 `GET`、74 个 `POST`、22 个 `PUT`、24 个 `DELETE`。
- 已确认 REST 基路径为 `${ZENTAO_BASE_URL}/api.php/v1`。
- API catalog 来源于禅道源码，不依赖页面演示文档或手写示例。

## 已注册工具

| Tool | 用途 | 写操作行为 |
| --- | --- | --- |
| `zentao_health_check` | 检查配置、catalog 状态、认证能力和写操作开关。 | 只读 |
| `zentao_get_workflow_guide` | 读取内置工作流指南模块，包括 Bug 修复、API catalog 使用、附件和写操作规则。 | 只读 |
| `zentao_search_api` | 查询本地 REST v1 catalog，不访问禅道服务。 | 只读 |
| `zentao_call_api` | 调用 catalog 中已登记的禅道 REST v1 API，支持 path params、query、body 和 dry-run。 | 非 GET 真实调用需要 `ZENTAO_ALLOW_ALL_REST_WRITE=true` |
| `zentao_list_bugs` | 按产品、项目或执行维度读取 Bug 列表，返回归一化摘要和原始响应。 | 只读 |
| `zentao_list_my_work` | 读取当前登录用户的禅道“我的工作”列表，默认返回指派给当前用户的 Bug。 | 只读 |
| `zentao_get_bug` | 读取单个 Bug 详情，返回归一化摘要和原始响应。 | 只读 |
| `zentao_download_file` | 下载禅道附件到 `ZENTAO_ATTACHMENT_DIR`。 | 文件写入限制在附件目录 |
| `zentao_add_bug_comment` | 准备 Bug 评论回写。当前 REST v1 catalog 中没有 `/comments` entry，因此保持 dry-run。 | 默认 dry-run |
| `zentao_confirm_bug` | 通过 `POST /bugs/:id/confirm` 确认 Bug。 | 默认 dry-run；真实写入需要 `ZENTAO_ALLOW_CONFIRM_BUG=true` |
| `zentao_resolve_bug` | 通过 `POST /bugs/:id/resolve` 解决 Bug。 | 默认 dry-run；真实写入需要 `ZENTAO_ALLOW_RESOLVE_BUG=true` |

## 安装与运行

推荐用原生二进制的绝对路径启动，减少常驻进程。通过 npm 安装时，先确认压缩包包含当前系统和 CPU 架构，然后运行 `npm install -g ./zentao-bugfix-mcp-<版本>.tgz`，将启动命令设为 `zentao-bugfix-mcp`，无需参数。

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

## 环境变量

通过 MCP 客户端的环境变量传入配置，程序不会自动读取 `.env`。

| 变量 | 是否必需 | 用途 |
| --- | --- | --- |
| `ZENTAO_BASE_URL` | 是 | 禅道站点根路径。Server 会拼接 `/api.php/v1`。 |
| `ZENTAO_TOKEN` | 否 | 已有禅道 REST token，优先使用。 |
| `ZENTAO_ACCOUNT` | 否 | `ZENTAO_TOKEN` 为空时，用于换取 token 的账号。 |
| `ZENTAO_PASSWORD` | 否 | 配合 `ZENTAO_ACCOUNT` 使用的密码。 |
| `ZENTAO_ALLOWED_PRODUCTS` | 否 | 可选的产品维度读取白名单，逗号分隔。 |
| `ZENTAO_ALLOWED_PROJECTS` | 否 | 可选的项目维度读取白名单，逗号分隔。 |
| `ZENTAO_ALLOWED_EXECUTIONS` | 否 | 可选的执行维度读取白名单，逗号分隔。 |
| `ZENTAO_ALLOW_CONFIRM_BUG` | 否 | 允许 `zentao_confirm_bug` 执行真实确认。 |
| `ZENTAO_ALLOW_RESOLVE_BUG` | 否 | 允许 `zentao_resolve_bug` 执行真实解决。 |
| `ZENTAO_ALLOW_ALL_REST_WRITE` | 否 | 允许 `zentao_call_api` 执行真实非 GET 调用。 |
| `ZENTAO_ATTACHMENT_DIR` | 否 | 附件下载目录，默认 `<temp>/zentao-bugfix-mcp`。 |

认证顺序：

1. 如果提供了 `ZENTAO_TOKEN`，优先使用 token。
2. 否则使用 `ZENTAO_ACCOUNT` 和 `ZENTAO_PASSWORD` 调用 `POST /api.php/v1/tokens` 换取 token。

真实地址、账号、密码和 token 只能保存在已忽略的本地配置中，不得写入已提交文档、日志或验收记录。

## 安全模型

默认设计是优先只读，并且所有通用 API 调用都受 catalog 约束：

- `zentao_call_api` 只能调用生成的 REST v1 catalog 中存在的 route。
- 默认允许 `GET` 调用。
- 认证用 `POST /tokens` 默认允许。
- 其他 `POST`、`PUT`、`PATCH`、`DELETE` 需要 `ZENTAO_ALLOW_ALL_REST_WRITE=true`。
- 场景写工具使用独立开关，例如 `ZENTAO_ALLOW_CONFIRM_BUG` 和 `ZENTAO_ALLOW_RESOLVE_BUG`。
- `dryRun=true` 只返回准备好的请求，不执行写入。
- 缺 entry 的 catalog route 返回 `API_ROUTE_NOT_IMPLEMENTED`，Server 不会静默退回 legacy endpoint。
- 附件下载限制在 `ZENTAO_ATTACHMENT_DIR`。
- Server 不默认解决 Bug、不默认关闭 Bug、不默认指派 Bug。

[源码与构建说明](https://github.com/haokejie/zentao-bugfix-mcp)
