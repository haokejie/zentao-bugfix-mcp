# P9 后台请求日志时间格式任务

> 文档状态：已完成归档。
>
> 本文记录后台请求日志时间展示格式调整。当前实现已落地到 `apps/admin-web`，后续如日志存储格式变化，应同步检查 `RequestLogStore`、后台 API 和页面展示。

## 1. 任务目标

后台请求日志页面中的时间统一展示为：

```text
YYYY-MM-DD HH:mm:ss
```

实现要求：

- 使用 `dayjs` 在 `apps/admin-web` 展示层格式化。
- 不修改后端日志存储格式，`RequestLogStore` 继续保存 ISO timestamp，便于排序、过滤和机器读取。
- 日志列表和日志详情保持一致显示格式。
- 不影响 `/mcp`、`/api/*` 和 Docker 容器部署。

## 2. 设计说明

| 模块 | 方案 |
| --- | --- |
| 依赖 | 在 `apps/admin-web` 增加 `dayjs` 运行时依赖 |
| 列表展示 | `NDataTable` 的 `timestamp` 列使用 render 格式化 |
| 详情展示 | drawer 描述和 JSON 详情中的 `timestamp` 使用同一格式化函数 |
| 后端日志 | 不修改，继续写 ISO 字符串 |
| 异常值 | 时间为空或解析失败时显示 `-` 或原始值 |

## 3. 开发进度

| ID | 任务 | 状态 | 交付物 |
| --- | --- | --- | --- |
| P9-1 | 创建任务规划 | 已完成 | `task/ADMIN_LOG_TIME_FORMAT_PLAN.md` |
| P9-2 | 引入 `dayjs` | 已完成 | `apps/admin-web/package.json` |
| P9-3 | 格式化日志列表时间 | 已完成 | `apps/admin-web/src/App.vue` |
| P9-4 | 格式化日志详情时间 | 已完成 | `apps/admin-web/src/App.vue` |
| P9-5 | 构建和容器验证 | 已完成 | `pnpm typecheck`、`pnpm build:admin-web`、Docker rebuild、Playwright 页面检查 |

## 4. 验收标准

- 日志列表时间形如 `2026-05-19 19:30:00`。
- 日志详情顶部时间和详情 JSON 中的 `timestamp` 同样为 `YYYY-MM-DD HH:mm:ss`。
- `pnpm typecheck` 通过。
- `pnpm build:admin-web` 通过。
- Docker 容器根路径 `/` 可访问后台页面。

## 5. 验证结果

- `pnpm typecheck`：通过。
- `pnpm build:admin-web`：通过。
- `pnpm docker:build:mcp-http`：通过。
- 已重启 `zentao-mcp-http-preview` 预览容器。
- Playwright 登录后台并读取请求日志首行时间，确认格式为 `YYYY-MM-DD HH:mm:ss`。
