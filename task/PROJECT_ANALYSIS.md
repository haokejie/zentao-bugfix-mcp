# 项目分析

> 文档状态：已被取代，仅保留为早期项目分析记录。
>
> 本文中的 `packages/mcp`、`packages/shared` 和“当前重构执行状态”是 P1-P5 阶段的历史方案。当前实际架构已在 P8 中调整为 `apps/mcp-stdio`、`apps/mcp-http`、`apps/debug-api`、`apps/web`、`apps/admin-web`、`packages/zentao-core` 和 `packages/mcp-tools`。当前有效架构以 [PUBLISH_DEPLOYMENT_PLAN.md](PUBLISH_DEPLOYMENT_PLAN.md) 和 [README.md](README.md) 为准。

## 1. 重构前状态

重构前仓库是一个单包 TypeScript MCP Server：

```text
.
├── src/
│   ├── server.ts
│   ├── config.ts
│   ├── tools/
│   ├── zentao/
│   └── utils/
├── bin/cli.js
├── data/zentao-api-v1-catalog.json
├── docs/
├── scripts/
├── package.json
├── tsconfig.json
└── tsup.config.ts
```

已完成能力：

- MCP stdio 服务入口。
- `tsup` ESM 打包。
- `zentao_*` 前缀的 7 个初始 tools。
- 禅道 REST v1 catalog 生成脚本和 catalog 数据。
- 开发规范、工具契约和需求文档。

## 2. 当前不足

| 问题 | 影响 |
| --- | --- |
| 根目录既是项目根又是 MCP 包 | 加入前端后依赖、构建和发布边界会混在一起 |
| REST v1 覆盖需要长期跟随源码 | 已按当前源码生成 142 条 route catalog；后续升级禅道需重新生成并跑测试 |
| 真实写入风险 | 当前内网环境允许 `ZENTAO_ALLOW_ALL_REST_WRITE=true`，生产和个人环境必须关闭 |
| 缺 entry 路由不可伪造 | 7 条 route 缺少 entry，只能登记为 `MISSING` 并返回错误 |
| normalizer 仍需保持宽松 | Bug 列表和详情保留 `raw`，避免不同部署字段差异导致信息丢失 |

## 3. 架构调整结论

建议重构为 `pnpm workspace`，并拆分为：

```text
.
├── apps/
│   └── web/              # Vue + Vite 调试前端
├── packages/
│   ├── mcp/              # MCP stdio 服务，可独立打包发布
│   └── shared/           # 可选：共享类型、错误码、契约
├── task/                 # 开发任务规划
├── docs/                 # 项目文档
├── package.json          # workspace 根脚本
└── pnpm-workspace.yaml
```

原因：

- MCP 和 Web 前端可以独立安装依赖、独立构建、独立发布。
- Vue/Vite 依赖不会污染 MCP 运行包。
- Debug HTTP 服务可以作为 MCP 包内的开发入口，复用禅道 client 和业务 service。
- 后续如需新增 CLI、测试工具或本地 mock server，也能放在独立 package 或 app 中。

## 4. 当前重构执行状态

P1-P5 主体已落地，当前目标结构：

```text
.
├── apps/
│   └── web/
├── packages/
│   └── mcp/
├── docs/
├── task/
├── package.json
└── pnpm-workspace.yaml
```

已执行：

- `apps/mcp-stdio` 独立承载 MCP stdio 服务。
- MCP tools 已抽出 `ZentaoService`，服务层供 MCP stdio 和 Debug HTTP 复用。
- `apps/debug-api/src/debug-server.ts` 已提供本地 Debug HTTP API，包含 `/api/rest/call` 通用 REST 调试入口。
- `apps/web` 是 Vue 3 + Vite + TypeScript 前端包，包含 Health、REST Explorer、Bug、附件、评论 dry-run 面板。
- 根 `package.json` 改为 workspace 管理入口。
- `pnpm-workspace.yaml` 已创建。
- REST v1 catalog 已从 `/Users/zoujunkun/githubwork/zentaopms-zentaopms_22.1_20260413/config/apiv1.php` 重新生成。

验证结果：

- `pnpm typecheck` 通过。
- `pnpm build:mcp` 通过。
- `pnpm build:web` 通过。
- `pnpm build` 通过。
- `pnpm smoke:mcp` 通过。
- catalog 生成脚本迁移后可用。
