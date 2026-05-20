# P10 HTTP MCP 附件下载语义修正

> 文档状态：当前有效，已完成归档。
>
> 本文记录 HTTP MCP 附件下载从“容器本地落盘”调整为“短期 URL + 流式代理”的实现和验收。当前 `zentao_download_file` 的 transport 差异以本文和 `docs/TOOL_CONTRACT.md` 为准。

## 背景

stdio MCP 运行在用户本机，`zentao_download_file` 下载到 `ZENTAO_ATTACHMENT_DIR` 并返回 `localPath` 是合理的。

HTTP MCP 运行在服务器或容器内，如果仍然把附件下载到容器本地，再返回容器路径给 AI 客户端，客户端无法直接使用该路径。因此 HTTP MCP 的附件下载语义需要调整为“返回短期下载 URL，由客户端自行下载到本地”。

## 目标

- 保持 stdio MCP 行为不变：附件写入本机 `ZENTAO_ATTACHMENT_DIR`，返回 `localPath`。
- HTTP MCP 下 `zentao_download_file` 不默认落盘容器，改为返回短期 `downloadUrl`。
- HTTP 服务新增 `GET /files/download?token=...`，校验一次性 token 后实时从禅道拉取附件并 stream 给客户端。
- 下载 token 不写入请求日志，不暴露禅道 token。
- 更新工具契约、部署文档和开发规范。

## 架构设计

| 模块 | 职责 |
| --- | --- |
| `packages/zentao-core/src/zentao/client.ts` | 新增 `openFileDownload()`，返回禅道附件响应流和文件元信息；保留 `downloadFile()` 本地落盘 |
| `apps/mcp-http/src/routes/files.ts`、`apps/mcp-http/src/services/download-ticket-store.ts` | 一次性下载票据、HTTP download URL 生成、`/files/download` 代理 stream |
| `packages/mcp-tools` | tool 名称和输入保持不变，由 HTTP app 注入 transport-aware service |
| `docs/TOOL_CONTRACT.md` | 明确 stdio 与 HTTP 输出差异 |

## 开发进度

| 编号 | 任务 | 状态 | 说明 |
| --- | --- | --- | --- |
| P10-1 | 分析现有附件下载链路 | 已完成 | 确认 HTTP MCP 当前返回容器 `localPath` 不适合远程场景 |
| P10-2 | 核心客户端支持响应流 | 已完成 | 新增 `openFileDownload()` |
| P10-3 | HTTP MCP 返回短期 URL | 已完成 | `zentao_download_file` 返回 `mode=signed-url` |
| P10-4 | HTTP 下载代理路由 | 已完成 | `GET /files/download?token=...` 实时 stream |
| P10-5 | 自动化测试 | 已完成 | 覆盖 signed URL、stream 下载、一次性 token |
| P10-6 | 文档同步 | 已完成 | 更新工具契约、部署和开发规范 |

## 测试与验收

- `pnpm typecheck` 通过。
- `pnpm vitest run apps/mcp-http/src` 通过。
- `pnpm build:mcp-http` 通过。
- `pnpm docker:build:mcp-http` 通过。
- HTTP MCP 调用 `zentao_download_file` 不返回 `localPath`。
- 返回的 `downloadUrl` 可下载附件内容。
- 同一个 `downloadUrl` 第二次使用返回未授权。
