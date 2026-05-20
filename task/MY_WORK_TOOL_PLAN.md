# P12 我的工作列表 Tool 计划

> 文档状态：已实现，待真实禅道页面对比验收。
>
> 本文规划新增 `zentao_list_my_work` 只读 MCP tool。该工具用于读取禅道“我的地盘 / 我的工作”列表，解决当前 `zentao_list_bugs` 必须传产品、项目或执行 ID 的限制。

## 1. 背景

用户页面：

```text
index.php?m=my&f=work&mode=bug&type=assignedTo
```

源码确认链路：

1. `module/my/control.php::work()` 根据 `mode=bug` 转发到 `my::bug()`。
2. `module/my/control.php::bug()` 在 `type=assignedTo` 时调用 `bug->getUserBugs($this->app->user->account, $type, ...)`。
3. `module/bug/model.php::getUserBugs()` 以当前登录用户过滤 `assignedTo`，并在工作台场景下排除 `closed` Bug。
4. REST v1 中 `api/v1/entries/user.php` 的 `GET /user?fields=bug&type=assignedTo` 会调用同一条 `my::bug()` 链路。

结论：

- 该页面不是产品维度 Bug 列表，不应要求 `productId`。
- 不能用 `GET /bugs` 替代；`api/v1/entries/bugs.php::get()` 没有产品参数时会返回 `Need product id.`。
- 新 tool 不应命名为 `zentao_list_my_bugs`，因为同一 REST entry 还覆盖任务、需求、待办、问题、风险和会议等“我的”列表。

## 2. 目标

新增只读工具：

```text
zentao_list_my_work
```

默认无参数时返回当前登录用户“指派给我的 Bug”：

```json
{
  "mode": "bug",
  "type": "assignedTo",
  "order": "id_desc",
  "page": 1,
  "limit": 20
}
```

对应 REST v1 调用：

```http
GET /api.php/v1/user?fields=bug&type=assignedTo&order=id_desc&limit=20&page=1
```

## 3. 非目标

- 不新增任何写能力。
- 不替代 `zentao_list_bugs` 的产品、项目、执行维度查询能力。
- 不调用传统页面 URL 或 legacy endpoint。
- 不抓取 HTML 页面。
- 初版不支持一次返回多个 mode；保持单 mode、单列表，避免响应过大。

## 4. Tool 契约草案

输入：

```ts
type Input = {
  mode?: "bug" | "task" | "story" | "todo" | "issue" | "risk" | "meeting";
  type?: string;
  order?: string;
  page?: number;
  limit?: number;
};
```

默认值：

| 字段 | 默认值 | 说明 |
| --- | --- | --- |
| `mode` | `bug` | 对齐当前用户需求，空参数查“指派给我的 Bug” |
| `type` | `assignedTo` | 对应工作台常用 tab |
| `order` | `id_desc` | 对齐源码默认排序 |
| `page` | `1` | 分页页码 |
| `limit` | `20` | 分页大小，建议 schema 限制 `1..100` |

输出：

```ts
type Output = {
  mode: string;
  type: string;
  page: number;
  limit: number;
  total: number;
  items: unknown[];
  raw: unknown;
};
```

Bug 模式下可复用现有 `normalizeBugList()` 输出 `items`。其他 mode 初版可以先返回 raw item 或轻量通用 summary，后续再按任务、需求等对象补专用 normalizer。

## 5. Mode 与字段映射

初版建议支持 REST v1 `userEntry::getInfo()` 已确认的字段：

| mode | REST fields | 默认 type | 返回容器 | 说明 |
| --- | --- | --- | --- | --- |
| `bug` | `bug` | `assignedTo` | `bug.bugs` | 当前核心需求 |
| `task` | `task` | `assignedTo` | `task.tasks` | 我的任务 |
| `story` | `story` | `assignedTo` | `story.stories` | 我的研发需求 |
| `todo` | `todo` | `before` 或另行确认 | `todo.todos` | 源码使用 `date` 参数，不完全等同 `type` |
| `issue` | `issue` | `assignedTo` 或源码固定 `createdBy` | `issue.issues` | 仅 max/ipd 版本有效 |
| `risk` | `risk` | `assignedTo` | `risk.risks` | 仅 max/ipd 版本有效 |
| `meeting` | `meeting` | `futureMeeting` | `meeting.meetings` | 仅 max/ipd 版本有效 |

实现前需要再次只读核对禅道源码：

- `api/v1/entries/user.php`
- `module/my/control.php`
- 对应业务模块 model，例如 `module/task`、`module/story`、`module/bug`

## 6. 实现范围

核心包：

- `packages/zentao-core/src/services/zentao-service.ts`
  - 新增 `ListMyWorkOptions`。
  - `ZentaoServiceApi` 增加 `listMyWork()`。
  - `ZentaoService` 实现 `listMyWork()`，调用 `client.request({ method: "GET", path: "/user", query })`。
- `packages/zentao-core/src/runtime.ts`
  - `ReloadableZentaoRuntime` 转发 `listMyWork()`。
- `packages/zentao-core/src/zentao/normalizers.ts`
  - 复用 `normalizeBugList()`。
  - 增加通用 `unwrapMyWorkList()` 或在 service 内局部解析响应容器。
- `packages/mcp-tools/src/tools/index.ts`
  - 注册 `zentao_list_my_work`。
  - 使用 zod schema 校验 mode、type、order、page、limit。

可选开发调试入口：

- `apps/debug-api/src/debug-server.ts`
  - 可新增 `GET /api/my/work`，便于本地 Web 调试。
- `apps/web`
  - 暂不作为初版必需项；如果后续要在调试台可视化“我的工作”，另开 UI 小任务。

文档：

- `README.md`
- `docs/REQUIREMENTS.md`
- `docs/TOOL_CONTRACT.md`
- `docs/DEVELOPMENT.md`
- 相关 Codex skill 源文件，见下一节
- `packages/zentao-core/data/workflow-guides.json` 通过 `pnpm build:skill` 同步生成

## 7. Skill 更新范围

P12 涉及 MCP tool 选择规则和 Bug 列表入口，因此相关 skill 必须同步更新，避免 Agent 继续把“无产品 ID 的 Bug 列表”导向 `GET /products` 或 `GET /bugs`。

需要更新的 skill 源文件：

| 文件 | 更新点 |
| --- | --- |
| `apps/zentao-fix-bug/SKILL.md` | Hard Rules 中加入 `zentao_list_my_work`，说明无 scope 时优先用它读取当前用户工作列表 |
| `apps/zentao-fix-bug/references/mcp-tools.md` | Scenario Tools 增加 `zentao_list_my_work`，说明它和 `zentao_list_bugs` 的边界 |
| `apps/zentao-fix-bug/references/workflow-bugfix.md` | “无 Bug ID / 无产品 ID”列表流程改为先用 `zentao_list_my_work`，只有需要产品维度时再查产品 |
| `apps/zentao-fix-bug/references/api-bugs.md` | Common Reads / No Global Bug List 中补充 `/user?fields=bug` 和新 tool 的推荐顺序 |
| `apps/zentao-fix-bug/references/api-catalog.md` | `GET /bugs` 限制说明中增加当前用户工作列表的正确替代路线 |
| `apps/zentao-fix-bug/references/failure-handling.md` | `Need product id.` 恢复建议中增加 `zentao_list_my_work` |
| `apps/zentao-fix-bug/references/index.md` | 如模块目录中提到 Bug 列表策略，同步更新 |

更新后必须运行：

```bash
pnpm build:skill
```

验收要求：

- `packages/zentao-core/data/workflow-guides.json` 中内置指南已同步新内容。
- skill 不再建议“没有 scope 时先查产品”作为唯一默认流程。
- skill 明确区分：
  - `zentao_list_my_work`：当前登录用户的我的工作列表，默认 Bug，不需要产品 ID。
  - `zentao_list_bugs`：产品、项目、执行维度 Bug 列表，需要对应 ID。

## 8. 设计细节

REST query 构造：

```ts
{
  fields: mode,
  type,
  order,
  page,
  limit
}
```

特殊点：

- `todo` 在源码中使用 `date` 参数而不是 `type` 参数；初版如支持 `todo`，需要明确 `type` 如何映射，或先不暴露 `todo`。
- `issue`、`risk`、`meeting` 受禅道版本影响，返回空列表是正常结果，不应视为错误。
- `assignedTo` 查询的是当前 token 对应用户，不应允许传任意 account 参数；如果后续需要查其他用户，应另行设计权限边界。
- 输出保留 `raw`，避免不同禅道版本或二开字段丢失。

## 9. 测试计划

单元测试：

- `listMyWork({})` 调用路径为 `/user`，query 包含 `fields=bug`、`type=assignedTo`、`order=id_desc`、`page=1`、`limit=20`。
- `listMyWork({ mode: "task", type: "assignedTo", limit: 10 })` 调用 `/user?fields=task...`。
- Bug 模式能从 `raw.bug.bugs` 或兼容容器中提取 `items`。
- 不触发产品、项目、执行 allowlist 校验。

MCP smoke：

- `listTools` 能列出 `zentao_list_my_work`。
- 调用空参数成功返回 envelope。

真实联调：

- 使用内网测试环境验证：

```http
GET http://192.168.4.18/api.php/v1/user?fields=bug&type=assignedTo&order=id_desc&limit=20&page=1
```

- 对比页面 `index.php?m=my&f=work&mode=bug&type=assignedTo` 的列表数量或前几条 ID。

基础命令：

```bash
pnpm typecheck
pnpm test
pnpm build:mcp
pnpm build:skill
```

如修改 Debug HTTP 或 Web，再补充：

```bash
pnpm build:debug-api
pnpm build:web
```

## 10. 验收标准

- 空参数调用 `zentao_list_my_work` 能返回当前登录用户指派给我的 Bug，不需要产品 ID。
- `zentao_list_bugs` 行为不变，仍只负责产品、项目、执行维度。
- `zentao_call_api` 安全边界不变。
- 新 tool 只读，不受写开关影响，也不新增写开关。
- 文档明确说明不要用 `GET /bugs` 当全局 Bug 列表。
- 相关 skill 源文件和 `workflow-guides.json` 已同步更新。
- `pnpm typecheck` 和 `pnpm build:mcp` 通过。

## 11. 待确认问题

- 初版是否只开放 `bug`、`task`、`story`，把 `todo`、`issue`、`risk`、`meeting` 放到后续扩展。
- `todo` 的输入字段是否单独设计为 `date`，避免把 `type` 误映射到源码不存在的参数。
- 是否需要 Debug HTTP `/api/my/work` 作为本地调试入口。
- 是否需要 Web 调试台新增“我的工作”面板。

## 12. 实施记录

日期：2026-05-20

已完成：

- 新增 `zentao_list_my_work` MCP tool。
- 新增 `ZentaoService.listMyWork()` 和 runtime 转发。
- 新增 `MyWorkMode` 类型和 `normalizeMyWorkList()`。
- 支持 `bug`、`task`、`story`、`todo`、`issue`、`risk`、`meeting` mode。
- 空参数默认查询 `mode=bug&type=assignedTo`。
- 同步 README、工具契约、需求文档、开发规范和 `zentao-fix-bug` skill 源文件。
- 运行 `pnpm build:skill` 同步 `packages/zentao-core/data/workflow-guides.json`。

验收记录：

- `pnpm exec vitest run packages/zentao-core/src/services/zentao-service.test.ts`：通过，8 个用例。
- `pnpm typecheck`：通过。
- `pnpm test`：通过，4 个测试文件、24 个用例。
- `pnpm build:mcp`：通过。
- `pnpm test:mcp-smoke`：通过，tools/list 包含 `zentao_list_my_work`。

未执行：

- 未对真实禅道页面 `index.php?m=my&f=work&mode=bug&type=assignedTo` 做列表 ID 对比。
