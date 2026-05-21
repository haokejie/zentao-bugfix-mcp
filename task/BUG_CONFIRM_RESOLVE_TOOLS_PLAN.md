# P13 Bug 确认与解决场景 Tool 计划

> 文档状态：已实现，待真实禅道 dry-run 和受控写入联调验收。
>
> 本文规划新增两个独立 MCP 场景工具：`zentao_confirm_bug` 和 `zentao_resolve_bug`。目标是把已确认的 REST v1 Bug 动作接口从通用 `zentao_call_api` 中提升为安全、可控、参数更明确的快捷工具。

## 1. 背景

试用后确认，Bug 修复闭环中“确认”和“解决”是高频状态动作。当前虽然可以通过 `zentao_call_api` 调用 REST v1 route，但每次都需要 Agent 查询 catalog、理解字段、构造路径和处理写开关，容易出现参数遗漏或误触发状态变更。

当前需求：

1. 单独封装“确认 Bug”工具。
2. 单独封装“解决 Bug”工具。
3. 继续遵守写操作默认 dry-run、显式开关、源码先行和文档同步规则。

## 2. 禅道源码确认

REST v1 route：

```php
$routes['/bugs/:id/confirm'] = 'bugConfirm';
$routes['/bugs/:id/resolve'] = 'bugResolve';
```

源码位置：

| 动作 | route | entry | controller |
| --- | --- | --- | --- |
| 确认 | `POST /bugs/:id/confirm` | `api/v1/entries/bugconfirm.php` | `bug::confirm()` |
| 解决 | `POST /bugs/:id/resolve` | `api/v1/entries/bugresolve.php` | `bug::resolve()` |

`bugConfirmEntry::post($bugID)` 确认点：

- 加载 `bug.confirm` controller。
- body 字段为 `assignedTo, mailto, comment, pri, type, status, deadline`。
- 读取旧 Bug 后执行 `batchSetPost($fields, $bug)`，未传字段可沿用旧 Bug 数据。
- controller 内会检查 Bug 是否存在、执行权限，并通过表单默认值设置 `confirmed=1`。
- 成功后返回格式化后的 Bug 对象。

`bugResolveEntry::post($bugID)` 确认点：

- 加载 `bug.resolve` controller。
- body 字段为 `resolution, resolvedBuild, resolvedDate, duplicateBug, assignedTo, uid, comment`。
- controller 内会检查 Bug 是否存在、执行权限。
- `buildBugForResolve()` 会设置 `status=resolved`、`confirmed=1`，`resolvedDate` 默认当前时间。
- 成功后返回格式化后的 Bug 对象。

解决动作的运行时约束：

| 条件 | 约束 |
| --- | --- |
| `resolution=fixed` | 未创建新 build 时，`resolvedBuild` 不能为空；REST entry 未暴露 `createBuild`，所以工具应要求 `resolvedBuild` |
| `resolution=duplicate` | `duplicateBug` 不能为空 |
| `resolution` 非空 | 源码会自动设置 `confirmed=1`，并在缺少 `resolvedBy` 时使用当前账号 |
| `assignedTo` 为空 | 源码可能按旧 Bug 打开人等规则回填，工具不应强制覆盖 |

结论：

- 两个 route 在当前 catalog 中均为 implemented，可作为场景工具封装。
- `zentao_confirm_bug` 是新增写动作，需要新增独立环境变量开关。
- `zentao_resolve_bug` 已在需求文档中预留，但当前未注册，需要按源码约束补齐安全契约。

## 3. Tool 契约草案

### 3.1 `zentao_confirm_bug`

用途：确认 Bug，将 Bug 标记为已确认，同时可按禅道原生 confirm 表单更新指派人、优先级、类型、状态、截止日期和备注。

输入：

```ts
type Input = {
  bugId: number;
  assignedTo?: string;
  mailto?: string | string[];
  comment?: string;
  pri?: string | number;
  type?: string;
  status?: string;
  deadline?: string;
  dryRun?: boolean;
};
```

默认值：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `dryRun` | `true` | 默认只返回请求摘要，不访问真实写接口 |

真实写入条件：

- `dryRun=false`。
- `ZENTAO_ALLOW_CONFIRM_BUG=true`。
- 不依赖 `ZENTAO_ALLOW_ALL_REST_WRITE`；通用写开关只控制 `zentao_call_api`。

输出：

```ts
type Output = {
  dryRun?: true;
  request: {
    method: "POST";
    path: "/api.php/v1/bugs/:id/confirm";
    pathParams: { id: number };
    body: Record<string, unknown>;
    route: { path: "/bugs/:id/confirm"; entry: "bugConfirm"; entryFile: string };
  };
  response?: unknown;
};
```

### 3.2 `zentao_resolve_bug`

用途：解决 Bug，将 Bug 状态变为 `resolved`，并通过 action route 的 `comment` 字段写入修复说明与验证结果。

输入：

```ts
type Input = {
  bugId: number;
  resolution: "fixed" | "duplicate" | "wontfix" | "postponed" | "external" | "bydesign" | "notrepro";
  resolvedBuild?: string | number;
  resolvedDate?: string;
  duplicateBug?: number;
  assignedTo?: string;
  uid?: string;
  comment: string;
  verificationResult: string;
  dryRun?: boolean;
};
```

默认值：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `dryRun` | `true` | 默认只返回请求摘要，不访问真实写接口 |

工具级校验：

| 条件 | 校验 |
| --- | --- |
| `resolution=fixed` | `resolvedBuild` 必填 |
| `resolution=duplicate` | `duplicateBug` 必填 |
| `comment` | 必填，说明修复摘要 |
| `verificationResult` | 必填，说明验证命令和关键结果；不能只写“已验证” |

真实写入条件：

- `dryRun=false`。
- `ZENTAO_ALLOW_RESOLVE_BUG=true`。
- 不依赖 `ZENTAO_ALLOW_ALL_REST_WRITE`；通用写开关只控制 `zentao_call_api`。

输出：

```ts
type Output = {
  dryRun?: true;
  request: {
    method: "POST";
    path: "/api.php/v1/bugs/:id/resolve";
    pathParams: { id: number };
    body: Record<string, unknown>;
    route: { path: "/bugs/:id/resolve"; entry: "bugResolve"; entryFile: string };
  };
  response?: unknown;
};
```

## 4. 安全边界

- 两个工具都必须默认 `dryRun=true`。
- `dryRun=true` 永远不能访问真实禅道写接口。
- `zentao_confirm_bug` 必须新增并检查 `ZENTAO_ALLOW_CONFIRM_BUG`。
- `zentao_resolve_bug` 必须检查已有 `ZENTAO_ALLOW_RESOLVE_BUG`。
- 开关未启用时真实写入返回稳定错误码，不能静默降级为成功。
- 不新增关闭 Bug、删除 Bug 或批量状态变更能力。
- 不调用 legacy endpoint，不抓取页面，不绕过 REST v1 catalog。
- 返回中必须包含请求摘要、目标 Bug ID、route、entry 和原始响应。

建议错误码：

| 错误码 | 场景 |
| --- | --- |
| `ZENTAO_CONFIRM_BUG_DISABLED` | 未启用 `ZENTAO_ALLOW_CONFIRM_BUG` 时执行真实确认 |
| `ZENTAO_RESOLVE_BUG_DISABLED` | 未启用 `ZENTAO_ALLOW_RESOLVE_BUG` 时执行真实解决 |
| `ZENTAO_RESOLVE_BUILD_REQUIRED` | `resolution=fixed` 但缺少 `resolvedBuild` |
| `ZENTAO_DUPLICATE_BUG_REQUIRED` | `resolution=duplicate` 但缺少 `duplicateBug` |
| `ZENTAO_VERIFICATION_REQUIRED` | 解决 Bug 时缺少验证结果 |

## 5. 实现范围

核心代码：

| 文件 | 变更 |
| --- | --- |
| `packages/zentao-core/src/config.ts` | 增加 `allowConfirmBug` 与运行时配置字段，读取 `ZENTAO_ALLOW_CONFIRM_BUG` |
| `packages/zentao-core/src/services/zentao-service.ts` | 增加 `ConfirmBugOptions`、`ResolveBugOptions`、`confirmBug()`、`resolveBug()` |
| `packages/zentao-core/src/runtime.ts` | 转发新增 service 方法 |
| `packages/mcp-tools/src/tools/index.ts` | 注册 `zentao_confirm_bug` 和 `zentao_resolve_bug`，使用 zod 校验输入 |

文档与指南：

| 文件 | 变更 |
| --- | --- |
| `docs/REQUIREMENTS.md` | 工具清单中加入 `zentao_confirm_bug`，将 `zentao_resolve_bug` 状态改为计划实现或已实现 |
| `docs/TOOL_CONTRACT.md` | 增加两个 tool 的输入、输出、规则和错误码 |
| `docs/DEVELOPMENT.md` | 写操作独立开关列表加入 `ZENTAO_ALLOW_CONFIRM_BUG` |
| `README.md` / `README.en.md` | 工具列表和环境变量示例同步更新 |
| `apps/mcp-stdio/README.en.md` | stdio 包工具列表同步更新 |
| `apps/zentao-fix-bug/references/*.md` | 场景工具、Bug API、写操作指南同步更新 |
| `packages/zentao-core/data/workflow-guides.json` | 修改指南源文件后通过 `pnpm build:skill` 重新生成 |

测试：

| 文件 | 变更 |
| --- | --- |
| `packages/zentao-core/src/services/zentao-service.test.ts` | 覆盖 dry-run、开关关闭拒绝、fixed 缺 build、duplicate 缺 duplicateBug、验证结果缺失 |
| `packages/mcp-tools` 相关测试 | 覆盖 tool 注册和 zod 输入约束 |
| `apps/debug-api` / `apps/mcp-http` 相关测试 | 如 health/config 输出新增 `confirmBugEnabled`，同步期望值 |

## 6. 实现步骤

1. 扩展配置模型，加入 `ZENTAO_ALLOW_CONFIRM_BUG` 和 `confirmBugEnabled` health 输出。
2. 在 service 层新增通用内部 helper，例如 `buildBugActionRequest()`，复用 route 查找、path 插值、dry-run 摘要与真实请求结构。
3. 实现 `confirmBug()`：仅透传已提供字段，dry-run 返回请求摘要，真实写入检查 `allowConfirmBug`。
4. 实现 `resolveBug()`：先做工具级条件校验，再组装 body；将 `verificationResult` 合并进 `comment` 或随请求摘要返回，确保禅道 action comment 中可见验证结果。
5. 在 `packages/mcp-tools/src/tools/index.ts` 注册两个 tool，schema 默认 `dryRun=true`。
6. 同步文档、README、skill references 和 workflow guide 生成物。
7. 补最小单元测试和注册测试。
8. 按项目要求运行 `pnpm typecheck`、`pnpm build:mcp`，必要时运行最小相关测试。
9. 用真实联调环境先执行 dry-run，再在本地 `.env` 显式开启对应开关后做受控 smoke。

## 7. 验收标准

- `zentao_health_check` 返回 `confirmBugEnabled` 和现有 `resolveBugEnabled`。
- `listTools` 能看到 `zentao_confirm_bug` 和 `zentao_resolve_bug`。
- 两个工具默认 dry-run，返回请求摘要且不会访问真实写接口。
- 开关关闭时，`dryRun=false` 返回稳定错误码。
- `zentao_resolve_bug` 对 `fixed` 缺 `resolvedBuild`、`duplicate` 缺 `duplicateBug`、缺少验证结果分别拒绝。
- 开关开启后，真实调用使用 REST v1 `/bugs/:id/confirm` 和 `/bugs/:id/resolve`，返回统一 `ToolEnvelope`。
- 文档、README、内置 workflow guide 与实现保持一致。

## 8. 风险与待确认项

| 风险 | 处理 |
| --- | --- |
| 禅道不同部署的 `resolutionList` 可能有差异 | 初版按 22.1 开源版常见值限制；如联调发现二开值，再改为 catalog/options 驱动 |
| `fixed` 对 `resolvedBuild` 的要求较强 | 依据当前源码 entry 未暴露 `createBuild`，工具先要求 `resolvedBuild`，避免真实调用失败 |
| `comment` 与 `verificationResult` 分离后禅道只保存 `comment` | 实现时应把验证结果写入最终 `comment` 文本，dry-run 展示最终 body |
| 确认动作是否允许空 body | REST entry 会读取旧 Bug 并 batchSetPost；工具仍应发送空对象或已提供字段，并在 dry-run 展示最终 body |
| 是否要求 `ZENTAO_ALLOW_ALL_REST_WRITE` | 场景工具按独立开关控制；通用 `zentao_call_api` 继续由 `ZENTAO_ALLOW_ALL_REST_WRITE` 控制 |

## 9. 当前建议

已实现 `zentao_confirm_bug` 和 `zentao_resolve_bug` 的 dry-run、开关拒绝和输入校验。下一步建议先做 MCP listTools 和 dry-run smoke，再在本地 `.env` 显式开启对应开关后做受控真实联调。
