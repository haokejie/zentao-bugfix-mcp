# 开发任务规划

本目录用于沉淀 `zentao-bugfix-mcp` 后续开发任务、目标架构、测试方案和验收标准。

## 文档状态

| 文档 | 状态 | 说明 |
| --- | --- | --- |
| [P14_RUST_BACKEND_PLAN.md](P14_RUST_BACKEND_PLAN.md) | 本地验收通过 | P14 Rust 后端、兼容测试与发布验证 |
| [BUG_CONFIRM_RESOLVE_TOOLS_PLAN.md](BUG_CONFIRM_RESOLVE_TOOLS_PLAN.md) | 已实现，待联调验收 | P13 新增 `zentao_confirm_bug` 和 `zentao_resolve_bug` 两个 Bug 状态场景工具，封装 REST v1 confirm/resolve route |
| [MY_WORK_TOOL_PLAN.md](MY_WORK_TOOL_PLAN.md) | 已实现，待真实页面对比验收 | P12 新增 `zentao_list_my_work` 只读工具，支持不传产品 ID 查询当前用户我的工作列表，默认 mode 为 `bug` |
| [P11_HTTP_MCP_FASTIFY_REFACTOR_PLAN.md](P11_HTTP_MCP_FASTIFY_REFACTOR_PLAN.md) | 已完成 | HTTP MCP 从原生 `node:http` 干净重构为 Fastify 的架构、目录、进度、测试和验收记录 |
| [PUBLISH_DEPLOYMENT_PLAN.md](PUBLISH_DEPLOYMENT_PLAN.md) | 历史参考 | P8 多应用拆分、stdio npm、HTTP MCP 容器发布方案和验收记录 |
| [HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md](HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md) | 当前有效 | P10 HTTP MCP 附件下载改为短期 URL 和流式代理 |
| [ADMIN_LOG_TIME_FORMAT_PLAN.md](ADMIN_LOG_TIME_FORMAT_PLAN.md) | 已完成归档 | P9 后台请求日志时间格式统一为 `YYYY-MM-DD HH:mm:ss` |
| [ONLINE_MCP_HTTP_PLAN.md](ONLINE_MCP_HTTP_PLAN.md) | 历史参考，部分过时 | P7 在线 MCP 方案已被 P8/P10 落地结果修订；其中“未开始/部分完成”等状态不再代表当前进度 |
| [TEST_ACCEPTANCE.md](TEST_ACCEPTANCE.md) | 历史参考，部分过时 | P0-P6 验收基线；最新发布验收以 P8/P10 和 `docs/DEPLOYMENT.md` 为准 |
| [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) | 历史参考，部分过时 | P0-P6 开发计划；其中 `packages/mcp` 等旧路径已被 P8 多应用架构取代 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 已被取代 | 早期目标架构草案；当前架构以 P8 文档和实际 `apps/*`、`packages/*` 为准 |
| [PROJECT_ANALYSIS.md](PROJECT_ANALYSIS.md) | 已被取代 | 早期项目分析和 workspace 初版建议；当前结构已由 P8 完成重构 |

## 当前实现

P14 将禅道访问、工具注册、管理和调试入口合并到 `apps/server`。两个 Vue 应用保留原接口。当前开发和发布命令见 [开发规范](../docs/DEVELOPMENT.md) 与[部署说明](../docs/DEPLOYMENT.md)。早期任务保留当时的技术选型和源码路径，仅供追溯。

P12 的真实页面比对和 P13 的真实禅道写入仍需单独验收。P14 使用模拟禅道验证接口兼容。
