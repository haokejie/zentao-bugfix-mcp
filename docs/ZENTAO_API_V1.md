# 禅道 REST API v1 源码整理

> 本文档由 `packages/zentao-core/scripts/extract-zentao-api-v1.mjs` 自动生成，请勿手工修改。需要补充接口说明时，请修改生成脚本或新增可合并的 annotation 数据层，然后重新生成本文档和 `packages/zentao-core/data/zentao-api-v1-catalog.json`。

生成时间：2026-05-19T09:01:06.143Z

源码目录：

```text
/Users/zoujunkun/githubwork/zentaopms-zentaopms_22.1_20260413
```

基路径：

```text
/api.php/v1
```

准入规则：

- 路由定义来自 `config/apiv1.php`。
- 实现来自 `api/v1/entries/*.php`。
- 有 route 但缺少 entry 文件的接口标记为 `MISSING`，MCP 默认不调用。
- 本文档以 `api.php/v1` 真实路由为准，不以 `dev/api` 页面演示数据为准。
- 正式 MCP 调用走 `stdio`；Debug HTTP 和 Vue REST Explorer 只用于本地调试。

## 生成字段说明

完整机器可读数据位于 `packages/zentao-core/data/zentao-api-v1-catalog.json`。下表仅展示压缩后的主要字段；更完整的接口用途、参数来源和源码追溯信息以 JSON catalog 为准。

| 字段 | 说明 |
| --- | --- |
| `summary` | 根据 HTTP method、route 和源码调用推断的接口用途 |
| `pathParamDetails` | URL path 参数含义、默认值和来源提示，例如 `:id` 应从哪个列表接口获得 |
| `queryParamDetails` | `param()` 读取的 query/filter 参数和默认值 |
| `bodyFieldDetails` | `batchSetPost`、`request()`、`setPost()` 相关 body/request 字段 |
| `requiredFields` | entry 中 `requireFields()` 声明的必填字段 |
| `controllerCalls` / `modelCalls` | entry 内部调用的禅道 controller/model，便于结合源码确认行为 |
| `responseShape` | 返回结构摘要，包括状态码、顶层字段和列表字段 |
| `writeEffect` | 写接口的效果类型、目标资源和动作 |
| `usageHints` | 面向 AI 和调试台的调用提示，包括 ID 来源和 dry-run 建议 |

## 汇总

| 指标 | 数量 |
| --- | ---: |
| REST route | 142 |
| 已实现 route | 135 |
| 缺少 entry 的 route | 7 |
| route 使用的 entry | 123 |
| 已实现 entry | 116 |

## 模块统计

| 模块 | Route | 已实现 | 缺失 | HTTP 方法 |
| --- | ---: | ---: | ---: | --- |
| bugs | 8 | 8 | 0 | GET:3, POST:7, PUT:1, DELETE:1 |
| builds | 2 | 2 | 0 | GET:2, POST:1, PUT:1, DELETE:1 |
| ciresults | 1 | 1 | 0 | POST:1 |
| comments | 1 | 0 | 1 | - |
| configurations | 2 | 2 | 0 | GET:2 |
| departments | 2 | 2 | 0 | GET:2, PUT:1, DELETE:1 |
| doclibs | 2 | 2 | 0 | GET:2 |
| docs | 2 | 2 | 0 | GET:2, PUT:1, DELETE:1 |
| executions | 9 | 8 | 1 | GET:7, POST:3, PUT:1, DELETE:1 |
| feedbacks | 4 | 4 | 0 | GET:3, POST:3, PUT:1, DELETE:1 |
| files | 2 | 2 | 0 | POST:1, GET:1, PUT:1 |
| gitlab | 1 | 1 | 0 | POST:1 |
| groups | 1 | 1 | 0 | GET:1 |
| host | 2 | 2 | 0 | POST:2 |
| issues | 2 | 2 | 0 | GET:2, POST:1, PUT:1, DELETE:1 |
| jobs | 1 | 1 | 0 | GET:1 |
| langs | 1 | 1 | 0 | GET:1 |
| meetings | 2 | 1 | 1 | GET:1, POST:1 |
| modules | 1 | 1 | 0 | GET:1 |
| mr | 1 | 1 | 0 | POST:1 |
| options | 1 | 1 | 0 | GET:1 |
| ping | 1 | 1 | 0 | GET:1 |
| product | 1 | 1 | 0 | GET:1, PUT:1, DELETE:1 |
| productlines | 2 | 0 | 2 | - |
| productplans | 6 | 6 | 0 | GET:2, POST:5, PUT:1, DELETE:1 |
| products | 10 | 10 | 0 | GET:10, POST:7, PUT:1, DELETE:1 |
| programs | 5 | 5 | 0 | GET:5, POST:4, PUT:1, DELETE:1 |
| projects | 12 | 12 | 0 | GET:12, POST:8, PUT:1, DELETE:1 |
| releases | 2 | 2 | 0 | GET:2, PUT:1, DELETE:1 |
| reports | 1 | 1 | 0 | GET:1 |
| repos | 2 | 2 | 0 | GET:2 |
| requiredFields | 1 | 1 | 0 | GET:1 |
| risks | 2 | 2 | 0 | GET:2, POST:1, PUT:1, DELETE:1 |
| stories | 10 | 10 | 0 | GET:3, POST:8, PUT:1, DELETE:2 |
| storygrades | 1 | 1 | 0 | GET:1 |
| storyreviewerrequired | 1 | 1 | 0 | GET:1 |
| tabs | 1 | 1 | 0 | GET:1 |
| tasks | 11 | 11 | 0 | POST:10, GET:3, PUT:1, DELETE:1 |
| testcases | 3 | 3 | 0 | GET:3, POST:2, PUT:1, DELETE:1 |
| testsuites | 2 | 2 | 0 | GET:2, POST:1, DELETE:1 |
| testtasks | 2 | 2 | 0 | GET:2, POST:1, DELETE:1 |
| tickets | 4 | 2 | 2 | GET:2, POST:1, PUT:1, DELETE:1 |
| todos | 4 | 4 | 0 | GET:4, POST:1, PUT:1, DELETE:1 |
| tokens | 1 | 1 | 0 | POST:1 |
| user | 1 | 1 | 0 | GET:1, PUT:1, DELETE:1 |
| users | 2 | 2 | 0 | GET:2, POST:1, PUT:1, DELETE:1 |
| views | 1 | 1 | 0 | GET:1 |
| z | 4 | 4 | 0 | GET:4 |
| ztf | 1 | 1 | 0 | POST:1 |

## 缺少 Entry 的 Route

| Path | Entry | Expected File |
| --- | --- | --- |
| /comments | comments | api/v1/entries/comments.php |
| /tickets/:id/assign | ticketAssignto | api/v1/entries/ticketassignto.php |
| /tickets/:id/close | ticketClose | api/v1/entries/ticketclose.php |
| /productlines | productLines | api/v1/entries/productlines.php |
| /productlines/:id | productLine | api/v1/entries/productline.php |
| /executions/:id/members | executionMembers | api/v1/entries/executionmembers.php |
| /meetings/:id | meeting | api/v1/entries/meeting.php |

## Bug 相关接口

| Methods | Path | Entry | Entry File | 主要字段 |
| --- | --- | --- | --- | --- |
| GET, POST | /products/:id/bugs | bugs | api/v1/entries/bugs.php | title, project, execution, browser, branch, os, assignedTo, pri, module, severity, type, story, task, mailto, keywords, steps, uid, deadline, ... |
| GET | /projects/:id/bugs | projectBugs | api/v1/entries/projectbugs.php | - |
| GET | /executions/:id/bugs | executionBugs | api/v1/entries/executionbugs.php | - |
| GET, POST | /bugs | bugs | api/v1/entries/bugs.php | title, project, execution, browser, branch, os, assignedTo, pri, module, severity, type, story, task, mailto, keywords, steps, uid, deadline, ... |
| GET, PUT, DELETE | /bugs/:id | bug | api/v1/entries/bug.php | uid, title, project, execution, openedBuild, assignedTo, pri, severity, type, story, resolvedBy, resolvedBuild, resolvedDate, closedBy, resolution, product, plan, task, ... |
| POST | /bugs/:id/close | bugClose | api/v1/entries/bugclose.php | comment |
| POST | /bugs/:id/assign | bugAssign | api/v1/entries/bugassign.php | assignedTo, mailto, comment |
| POST | /bugs/:id/confirm | bugConfirm | api/v1/entries/bugconfirm.php | assignedTo, mailto, comment, pri, type, status, deadline |
| POST | /bugs/:id/resolve | bugResolve | api/v1/entries/bugresolve.php | resolution, resolvedBuild, resolvedDate, duplicateBug, assignedTo, uid, comment |
| POST | /bugs/:id/active | bugActive | api/v1/entries/bugactive.php | assignedTo, uid, openedBuild, comment |
| GET, POST | /bugs/:id/estimate | bugRecordEstimate | api/v1/entries/bugrecordestimate.php | id, dates, consumed, objectType, objectID, work |

## 全量 Route

| 模块 | Method | Path | Entry | Entry File | 用途 | Path Params | Query Params | Body/Request 字段 | 必填字段 | 返回摘要 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| tokens | POST | /tokens | tokens | api/v1/entries/tokens.php | 执行 token 动作 tokens | - | - | account, password, authKey, addAction | - | object; token |
| langs | GET | /langs | langs | api/v1/entries/langs.php | 查询 lang 列表或集合 | - | modules, lang | - | - | object |
| views | GET | /views | views | api/v1/entries/views.php | 查询 view 列表或集合 | - | position, tab, lite | - | - | object; html |
| groups | GET | /groups | groups | api/v1/entries/groups.php | 查询 group 列表或集合 | - | - | - | - | object |
| ping | GET | /ping | ping | api/v1/entries/ping.php | 查询 ping 列表或集合 | - | - | - | - | object; token, tokenLife |
| comments | MISSING | /comments | comments | api/v1/entries/comments.php | 缺少 entry 文件 | - | - | - | - | - |
| tabs | GET | /tabs/:module | tabs | api/v1/entries/tabs.php | 读取 tab 详情或子资源 | module | - | - | - | object-with-list; tabs |
| files | POST | /files | files | api/v1/entries/files.php | 执行 file 动作 file.ajaxUpload，源码调用 file.ajaxUpload | - | uid | - | - | object; id, url |
| files | GET | /files/:id | file | api/v1/entries/file.php | 读取 file 详情或子资源，源码调用 file.download | id | - | - | - | unknown |
| files | PUT | /files/:id | file | api/v1/entries/file.php | 更新 file | id | uid, action | - | - | object; id |
| feedbacks | GET | /feedbacks | feedbacks | api/v1/entries/feedbacks.php | 查询 feedback 列表或集合，源码调用 feedback.admin | - | fields, status, orderBy, limit, page | - | - | unknown |
| feedbacks | POST | /feedbacks | feedbacks | api/v1/entries/feedbacks.php | 执行 feedback 动作 feedback.create，源码调用 feedback.create | - | - | module, product, type, title, public, desc, status, feedbackBy, notify, uid, pri, notifyEmail | title, product | object |
| feedbacks | GET | /feedbacks/:id | feedback | api/v1/entries/feedback.php | 读取 feedback 详情或子资源，源码调用 feedback.adminView | id | - | - | - | object |
| feedbacks | PUT | /feedbacks/:id | feedback | api/v1/entries/feedback.php | 更新 feedback，源码调用 feedback.edit | id | - | module, product, type, title, public, desc, status, feedbackBy, notifyEmail, notify, uid, pri | - | object |
| feedbacks | DELETE | /feedbacks/:id | feedback | api/v1/entries/feedback.php | 删除 feedback，源码调用 feedback.delete | id | - | - | - | success-message |
| feedbacks | GET | /feedbacks/:id/assign | feedbackAssignto | api/v1/entries/feedbackassignto.php | 读取 feedbackAssignto 详情或子资源，源码调用 feedback.assignTo | id | - | - | - | unknown |
| feedbacks | POST | /feedbacks/:id/assign | feedbackAssignto | api/v1/entries/feedbackassignto.php | 执行 feedbackAssignto 动作 feedback.assignTo，源码调用 feedback.assignTo | id | - | assignedTo, comment, mailto | - | object |
| feedbacks | POST | /feedbacks/:id/close | feedbackClose | api/v1/entries/feedbackclose.php | 执行 feedbackClose 动作 feedback.close，源码调用 feedback.close | id | - | closedReason, comment, status | - | object |
| tickets | GET | /tickets | tickets | api/v1/entries/tickets.php | 查询 ticket 列表或集合，源码调用 ticket.browse | - | fields, status, orderBy, limit, page | - | - | unknown |
| tickets | POST | /tickets | tickets | api/v1/entries/tickets.php | 执行 ticket 动作 ticket.create，源码调用 ticket.create | - | - | module, product, type, openedBuild, assignedTo, deadline, title, desc, status, notify, uid, pri | title, product, module | object |
| tickets | GET | /tickets/:id | ticket | api/v1/entries/ticket.php | 读取 ticket 详情或子资源，源码调用 ticket.view | id | - | - | - | object |
| tickets | PUT | /tickets/:id | ticket | api/v1/entries/ticket.php | 更新 ticket，源码调用 ticket.edit | id | - | module, product, type, openedBuild, assignedTo, deadline, title, desc, status, notify, uid | - | object |
| tickets | DELETE | /tickets/:id | ticket | api/v1/entries/ticket.php | 删除 ticket，源码调用 ticket.delete | id | - | - | - | success-message |
| tickets | MISSING | /tickets/:id/assign | ticketAssignto | api/v1/entries/ticketassignto.php | 缺少 entry 文件 | - | - | - | - | - |
| tickets | MISSING | /tickets/:id/close | ticketClose | api/v1/entries/ticketclose.php | 缺少 entry 文件 | - | - | - | - | - |
| options | GET | /options/:type | options | api/v1/entries/options.php | 读取 option 详情或子资源 | type | product, execution | - | - | object-with-list; options |
| configurations | GET | /configurations | configs | api/v1/entries/configs.php | 查询 config 列表或集合 | - | - | - | - | object; key, value |
| configurations | GET | /configurations/:name | config | api/v1/entries/config.php | 读取 config 详情或子资源 | name | - | - | - | object; name |
| requiredFields | GET | /requiredFields | requiredfields | api/v1/entries/requiredfields.php | 查询 requiredfield 列表或集合 | - | - | - | - | object-with-list; method, fields, fieldsString |
| programs | GET | /programs/:id/products | products | api/v1/entries/products.php | 读取 product 详情或子资源，源码调用 program.product / project.manageProducts / product.all | id | fields, program, project, mergeChildren, status, order, limit, page, withUser | - | - | object-with-list; page, total, limit, products |
| programs | POST | /programs/:id/products | products | api/v1/entries/products.php | 创建 product，源码调用 product.create | id | - | program, line, name, PO, QD, RD, type, desc, whitelist, code, acl | name, code | object |
| products | GET | /products | products | api/v1/entries/products.php | 查询 product 列表或集合，源码调用 program.product / project.manageProducts / product.all | - | fields, program, project, mergeChildren, status, order, limit, page, withUser | - | - | object-with-list; page, total, limit, products |
| products | POST | /products | products | api/v1/entries/products.php | 创建 product，源码调用 product.create | - | - | program, line, name, PO, QD, RD, type, desc, whitelist, code, acl | name, code | object |
| products | GET | /products/:id | product | api/v1/entries/product.php | 读取 product 详情或子资源，源码调用 product.view / tree.browse | id | fields, moduleType, object, objectType | - | - | object; id, name |
| products | PUT | /products/:id | product | api/v1/entries/product.php | 更新 product，源码调用 product.edit | id | - | program, line, name, PO, QD, RD, type, desc, whitelist, status, acl, code | - | object |
| products | DELETE | /products/:id | product | api/v1/entries/product.php | 删除 product，源码调用 product.delete | id | - | - | - | success-message |
| product | GET | /product/:id | product | api/v1/entries/product.php | 读取 product 详情或子资源，源码调用 product.view / tree.browse | id | fields, moduleType, object, objectType | - | - | object; id, name |
| product | PUT | /product/:id | product | api/v1/entries/product.php | 更新 product，源码调用 product.edit | id | - | program, line, name, PO, QD, RD, type, desc, whitelist, status, acl, code | - | object |
| product | DELETE | /product/:id | product | api/v1/entries/product.php | 删除 product，源码调用 product.delete | id | - | - | - | success-message |
| productlines | MISSING | /productlines | productLines | api/v1/entries/productlines.php | 缺少 entry 文件 | - | - | - | - | - |
| productlines | MISSING | /productlines/:id | productLine | api/v1/entries/productline.php | 缺少 entry 文件 | - | - | - | - | - |
| productplans | GET | /productplans | productPlans | api/v1/entries/productplans.php | 查询 productPlan 列表或集合，源码调用 productplan.browse | - | product, branch, status, query, order, limit, page | - | - | object-with-list; page, total, limit, plans |
| productplans | POST | /productplans | productPlans | api/v1/entries/productplans.php | 执行 productPlan 动作 productplan.create，源码调用 productplan.create | - | product, branch, parent | branch, begin, end, title, desc, parent, product | - | object; message |
| products | GET | /products/:id/plans | productPlans | api/v1/entries/productplans.php | 读取 productPlan 详情或子资源，源码调用 productplan.browse | id | product, branch, status, query, order, limit, page | - | - | object-with-list; page, total, limit, plans |
| products | POST | /products/:id/plans | productPlans | api/v1/entries/productplans.php | 执行 productPlan 动作 productplan.create，源码调用 productplan.create | id | product, branch, parent | branch, begin, end, title, desc, parent, product | - | object; message |
| productplans | GET | /productplans/:id | productPlan | api/v1/entries/productplan.php | 读取 productPlan 详情或子资源，源码调用 productplan.view | id | fields | - | - | object |
| productplans | PUT | /productplans/:id | productPlan | api/v1/entries/productplan.php | 更新 productPlan，源码调用 productplan.edit / productplan.view | id | - | title, begin, end, desc, product, status | - | object |
| productplans | DELETE | /productplans/:id | productPlan | api/v1/entries/productplan.php | 删除 productPlan，源码调用 productplan.delete | id | - | - | - | success-message |
| productplans | POST | /productplans/:id/linkstories | productPlanLinkStories | api/v1/entries/productplanlinkstories.php | 执行 productPlanLinkStory 动作 productplan.linkStory，源码调用 productplan.linkStory / productplan.view | id | - | stories | - | object; message |
| productplans | POST | /productplans/:id/unlinkstories | productPlanUnlinkStories | api/v1/entries/productplanunlinkstories.php | 执行 productPlanUnlinkStory 动作 productplan.view，源码调用 productplan.view | id | - | stories | - | object |
| productplans | POST | /productplans/:id/linkbugs | productPlanLinkBugs | api/v1/entries/productplanlinkbugs.php | 执行 productPlanLinkBug 动作 productplan.linkBug，源码调用 productplan.linkBug / productplan.view | id | - | bugs | - | object; message |
| productplans | POST | /productplans/:id/unlinkbugs | productPlanUnlinkBugs | api/v1/entries/productplanunlinkbugs.php | 执行 productPlanUnlinkBug 动作 productplan.view，源码调用 productplan.view | id | - | bugs | - | object |
| releases | GET | /releases | releases | api/v1/entries/releases.php | 查询 releas 列表或集合，源码调用 release.browse | - | product, branch, status, order, limit, page | - | - | object-with-list; page, total, limit, releases |
| products | GET | /products/:id/releases | releases | api/v1/entries/releases.php | 读取 releas 详情或子资源，源码调用 release.browse | id | product, branch, status, order, limit, page | - | - | object-with-list; page, total, limit, releases |
| projects | GET | /projects/:id/releases | projectReleases | api/v1/entries/projectreleases.php | 读取 projectReleas 详情或子资源，源码调用 projectrelease.browse | id | project, page, limit, execution, status, order | - | - | object-with-list; page, total, limit, releases |
| projects | POST | /projects/:id/releases | projectReleases | api/v1/entries/projectreleases.php | 执行 projectReleas 动作 projectrelease.create，源码调用 projectrelease.create | id | - | name, build, product, date, notify, mailto, desc | name, date | object |
| releases | GET | /releases/:id | release | api/v1/entries/release.php | 读取 release 详情或子资源，源码调用 release.view | id | - | - | - | object |
| releases | PUT | /releases/:id | release | api/v1/entries/release.php | 更新 release，源码调用 release.edit | id | - | name, build, status, desc | - | success-message |
| releases | DELETE | /releases/:id | release | api/v1/entries/release.php | 删除 release，源码调用 release.delete | id | - | - | - | success-message |
| stories | GET | /stories | stories | api/v1/entries/stories.php | 查询 story 列表或集合，源码调用 product.browse | - | product, branch, status, type, order, limit, page | - | - | object-with-list; page, total, limit, stories, requirements |
| stories | POST | /stories | stories | api/v1/entries/stories.php | 执行 story 动作 story.create，源码调用 story.create | - | product, branch, moduleID, storyID, objectID, bugID, type | title, spec, verify, module, reviewer, type, parent, moduleOptionMenu, source, sourceNote, category, pri, estimate, mailto, keywords, notifyemail, uid, status, plan, branch, grade, plans, branches, modules, product, needNotReview | title, spec, pri, category | object |
| products | GET | /products/:id/stories | stories | api/v1/entries/stories.php | 读取 story 详情或子资源，源码调用 product.browse | id | product, branch, status, type, order, limit, page | - | - | object-with-list; page, total, limit, stories, requirements |
| products | POST | /products/:id/stories | stories | api/v1/entries/stories.php | 执行 story 动作 story.create，源码调用 story.create | id | product, branch, moduleID, storyID, objectID, bugID, type | title, spec, verify, module, reviewer, type, parent, moduleOptionMenu, source, sourceNote, category, pri, estimate, mailto, keywords, notifyemail, uid, status, plan, branch, grade, plans, branches, modules, product, needNotReview | title, spec, pri, category | object |
| projects | GET | /projects/:id/stories | projectStories | api/v1/entries/projectstories.php | 读取 projectStory 详情或子资源，源码调用 projectstory.story | id | project, product, branch, status, order, limit, page | - | - | object-with-list; page, total, limit, stories |
| executions | GET | /executions/:id/stories | executionStories | api/v1/entries/executionstories.php | 读取 executionStory 详情或子资源，源码调用 execution.story | id | execution, storyType, order, status, limit, page | - | - | object-with-list; page, total, limit, stories |
| stories | GET | /stories/:id | story | api/v1/entries/story.php | 读取 story 详情或子资源，源码调用 story.view | id | tab, type | - | - | object |
| stories | PUT | /stories/:id | story | api/v1/entries/story.php | 更新 story，源码调用 story.edit | id | - | title, product, parent, reviewer, type, plan, module, source, sourceNote, category, pri, estimate, mailto, keywords, uid, stage, notifyEmail, status, needNotReview | - | object |
| stories | DELETE | /stories/:id | story | api/v1/entries/story.php | 删除 story，源码调用 story.delete | id | - | - | - | success-message |
| stories | POST | /stories/:id/change | storyChange | api/v1/entries/storychange.php | 执行 storyChange 动作 story.change，源码调用 story.change | id | - | reviewer, comment, executions, bugs, cases, tasks, reviewedBy, uid, title, spec, verify, status, needNotReview | title | object |
| stories | POST | /stories/:id/close | storyClose | api/v1/entries/storyclose.php | 执行 storyClose 动作 story.close，源码调用 story.close | id | - | closedReason, duplicateStory, comment | - | object |
| stories | POST | /stories/:id/active | storyActive | api/v1/entries/storyactive.php | 执行 storyActive 动作 story.activate，源码调用 story.activate | id | - | assignedTo, status, comment | - | object |
| stories | POST | /stories/:id/assign | storyAssignto | api/v1/entries/storyassignto.php | 执行 storyAssignto 动作 story.assignTo，源码调用 story.assignTo | id | - | assignedTo, comment | - | object |
| stories | GET | /stories/:id/estimate | storyRecordEstimate | api/v1/entries/storyrecordestimate.php | 读取 storyRecordEstimate 详情或子资源，源码调用 effort.createForObject | id | - | - | - | object; effort |
| stories | POST | /stories/:id/estimate | storyRecordEstimate | api/v1/entries/storyrecordestimate.php | 执行 storyRecordEstimate 动作 effort.createForObject，源码调用 effort.createForObject | id | - | id, dates, consumed, objectType, objectID, work | - | object |
| stories | DELETE | /stories/:id/recall | storyRecall | api/v1/entries/storyrecall.php | 删除 storyRecall，源码调用 story.recall | id | type | - | - | success-message |
| stories | POST | /stories/:id/review | storyReview | api/v1/entries/storyreview.php | 执行 storyReview 动作 story.review，源码调用 story.review | id | - | reviewedDate, result, closedReason, pri, estimate, comment | - | object |
| stories | POST | /stories/:id/submitreview | storySubmitReview | api/v1/entries/storysubmitreview.php | 执行 storySubmitReview 动作 story.submitReview，源码调用 story.submitReview | id | storyType | reviewer, needNotReview | - | object |
| storyreviewerrequired | GET | /storyreviewerrequired/:type | storyreviewerrequired | api/v1/entries/storyreviewerrequired.php | 读取 storyreviewerrequired 详情或子资源 | type | type | - | - | object; storyType, reviewerRequired |
| storygrades | GET | /storygrades | storygrade | api/v1/entries/storygrade.php | 查询 storygrade 列表或集合 | - | type, status | - | - | object |
| products | GET | /products/:id/bugs | bugs | api/v1/entries/bugs.php | 读取 bug 详情或子资源，源码调用 bug.browse | id | product, branch, status, order, limit, page | - | - | object-with-list; page, total, limit, bugs |
| products | POST | /products/:id/bugs | bugs | api/v1/entries/bugs.php | 创建 bug，源码调用 bug.create | id | product | title, project, execution, browser, branch, os, assignedTo, pri, module, severity, type, story, task, mailto, keywords, steps, uid, deadline, plan, feedbackBy, openedBuild, case, notifyEmail, caseVersion, product | title, pri, severity, type, openedBuild | object |
| projects | GET | /projects/:id/bugs | projectBugs | api/v1/entries/projectbugs.php | 读取 projectBug 详情或子资源，源码调用 project.bug | id | project, product, branch, order, build, status, limit, page | - | - | object-with-list; code, name, page, total, limit, bugs |
| executions | GET | /executions/:id/bugs | executionBugs | api/v1/entries/executionbugs.php | 读取 executionBug 详情或子资源，源码调用 execution.bug | id | execution, product, branch, order, build, status, limit, page | - | - | object-with-list; code, name, page, total, limit, bugs |
| bugs | GET | /bugs | bugs | api/v1/entries/bugs.php | 查询 bug 列表或集合，源码调用 bug.browse | - | product, branch, status, order, limit, page | - | - | object-with-list; page, total, limit, bugs |
| bugs | POST | /bugs | bugs | api/v1/entries/bugs.php | 创建 bug，源码调用 bug.create | - | product | title, project, execution, browser, branch, os, assignedTo, pri, module, severity, type, story, task, mailto, keywords, steps, uid, deadline, plan, feedbackBy, openedBuild, case, notifyEmail, caseVersion, product | title, pri, severity, type, openedBuild | object |
| bugs | GET | /bugs/:id | bug | api/v1/entries/bug.php | 读取 bug 详情或子资源，源码调用 bug.view | id | tab | - | - | object |
| bugs | PUT | /bugs/:id | bug | api/v1/entries/bug.php | 更新 bug，源码调用 bug.edit | id | - | uid, title, project, execution, openedBuild, assignedTo, pri, severity, type, story, resolvedBy, resolvedBuild, resolvedDate, closedBy, resolution, product, plan, task, module, steps, mailto, keywords, deadline, os, browser, feedbackBy, notifyEmail | - | object |
| bugs | DELETE | /bugs/:id | bug | api/v1/entries/bug.php | 删除 bug，源码调用 bug.delete | id | - | - | - | success-message |
| bugs | POST | /bugs/:id/close | bugClose | api/v1/entries/bugclose.php | 执行 bugClose 动作 bug.close，源码调用 bug.close | id | - | comment | - | object |
| bugs | POST | /bugs/:id/assign | bugAssign | api/v1/entries/bugassign.php | 执行 bugAssign 动作 bug.assignTo，源码调用 bug.assignTo | id | - | assignedTo, mailto, comment | - | object |
| bugs | POST | /bugs/:id/confirm | bugConfirm | api/v1/entries/bugconfirm.php | 执行 bugConfirm 动作 bug.confirm，源码调用 bug.confirm | id | - | assignedTo, mailto, comment, pri, type, status, deadline | - | object |
| bugs | POST | /bugs/:id/resolve | bugResolve | api/v1/entries/bugresolve.php | 执行 bugResolve 动作 bug.resolve，源码调用 bug.resolve | id | - | resolution, resolvedBuild, resolvedDate, duplicateBug, assignedTo, uid, comment | - | object |
| bugs | POST | /bugs/:id/active | bugActive | api/v1/entries/bugactive.php | 执行 bugActive 动作 bug.activate，源码调用 bug.activate | id | - | assignedTo, uid, openedBuild, comment | - | object |
| bugs | GET | /bugs/:id/estimate | bugRecordEstimate | api/v1/entries/bugrecordestimate.php | 读取 bugRecordEstimate 详情或子资源，源码调用 effort.createForObject | id | - | - | - | object; effort |
| bugs | POST | /bugs/:id/estimate | bugRecordEstimate | api/v1/entries/bugrecordestimate.php | 执行 bugRecordEstimate 动作 effort.createForObject，源码调用 effort.createForObject | id | - | id, dates, consumed, objectType, objectID, work | - | object |
| programs | GET | /programs/:id/projects | projects | api/v1/entries/projects.php | 读取 project 详情或子资源，源码调用 program.project / project.browse | id | program, fields, involved, status, order, limit, page, withUser | - | - | unknown |
| programs | POST | /programs/:id/projects | projects | api/v1/entries/projects.php | 创建 project，源码调用 project.create | id | - | name, begin, end, products, multiple, code, acl, program, whitelist, PM, model, parent | name, begin, end, products, code | object |
| products | GET | /products/:id/projects | productProjects | api/v1/entries/productprojects.php | 读取 productProject 详情或子资源，源码调用 product.project | id | product, fields, status, branch, involved, order, limit, page, withUser | - | - | unknown |
| products | POST | /products/:id/projects | productProjects | api/v1/entries/productprojects.php | 创建 productProject，源码调用 project.create | id | - | name, begin, end, products, code, acl, program, whitelist, PM, model, parent | name, code, begin, end, products | object |
| projects | GET | /projects | projects | api/v1/entries/projects.php | 查询 project 列表或集合，源码调用 program.project / project.browse | - | program, fields, involved, status, order, limit, page, withUser | - | - | unknown |
| projects | POST | /projects | projects | api/v1/entries/projects.php | 创建 project，源码调用 project.create | - | - | name, begin, end, products, multiple, code, acl, program, whitelist, PM, model, parent | name, begin, end, products, code | object |
| projects | GET | /projects/:id | project | api/v1/entries/project.php | 读取 project 详情或子资源，源码调用 project.view | id | fields, status | - | - | object |
| projects | PUT | /projects/:id | project | api/v1/entries/project.php | 更新 project，源码调用 project.edit | id | - | name, begin, end, acl, parent, desc, PM, whitelist, model, code, products, plans | - | object |
| projects | DELETE | /projects/:id | project | api/v1/entries/project.php | 删除 project，源码调用 project.delete | id | - | - | - | success-message |
| projects | GET | /projects/:id/executions | executions | api/v1/entries/executions.php | 读取 execution 详情或子资源，源码调用 project.execution / execution.all | id | fields, withProject, mergeChildren, status, order, product, limit, page | - | - | unknown |
| projects | POST | /projects/:id/executions | executions | api/v1/entries/executions.php | 创建 execution，源码调用 execution.create | id | project | project, name, begin, end, lifetime, desc, days, percent, parent, code, acl, PO, PM, QD, RD, whitelist, products, plans, teamMembers | name, begin, end, code | object |
| executions | GET | /executions | executions | api/v1/entries/executions.php | 查询 execution 列表或集合，源码调用 project.execution / execution.all | - | fields, withProject, mergeChildren, status, order, product, limit, page | - | - | unknown |
| executions | POST | /executions | executions | api/v1/entries/executions.php | 创建 execution，源码调用 execution.create | - | project | project, name, begin, end, lifetime, desc, days, percent, parent, code, acl, PO, PM, QD, RD, whitelist, products, plans, teamMembers | name, begin, end, code | object |
| executions | GET | /executions/:id | execution | api/v1/entries/execution.php | 读取 execution 详情或子资源，源码调用 execution.view / tree.browsetask | id | fields, status | - | - | object |
| executions | PUT | /executions/:id | execution | api/v1/entries/execution.php | 更新 execution，源码调用 execution.edit | id | - | project, name, begin, end, lifetime, desc, days, acl, status, PO, PM, QD, RD, code, whitelist, products | - | object |
| executions | DELETE | /executions/:id | execution | api/v1/entries/execution.php | 删除 execution，源码调用 execution.delete | id | - | - | - | success-message |
| executions | POST | /executions/:id/tasks/batchCreate | taskBatchCreate | api/v1/entries/taskbatchcreate.php | 执行 taskBatchCreate 动作 task.batchCreate，源码调用 task.batchCreate | id | execution, story, module, task | tasks, module, parent, name, color, type, estimate, estStarted, deadline, desc, pri, story | - | object; task |
| tasks | POST | /tasks/batchCreate | taskBatchCreate | api/v1/entries/taskbatchcreate.php | 执行 taskBatchCreate 动作 task.batchCreate，源码调用 task.batchCreate | - | execution, story, module, task | tasks, module, parent, name, color, type, estimate, estStarted, deadline, desc, pri, story | - | object; task |
| executions | GET | /executions/:id/tasks | tasks | api/v1/entries/tasks.php | 读取 task 详情或子资源，源码调用 my.task / execution.task | id | search, total, limit, page, order, type, status, mergeChildren | - | - | object-with-list; pri, assignedTo, status, id, name, page, total, limit |
| executions | POST | /executions/:id/tasks | tasks | api/v1/entries/tasks.php | 执行 task 动作 task.create，源码调用 task.create | id | - | name, type, mode, assignedTo, estimate, story, execution, project, module, pri, desc, estStarted, deadline, mailto, team, teamEstimate, multiple, uid, storyID, moduleID, copyTaskID, copyTodoID, teamSource | name, assignedTo, type, estStarted, deadline | object |
| tasks | GET | /tasks | tasks | api/v1/entries/tasks.php | 查询 task 列表或集合，源码调用 my.task / execution.task | - | search, total, limit, page, order, type, status, mergeChildren | - | - | object-with-list; pri, assignedTo, status, id, name, page, total, limit |
| tasks | POST | /tasks | tasks | api/v1/entries/tasks.php | 执行 task 动作 task.create，源码调用 task.create | - | - | name, type, mode, assignedTo, estimate, story, execution, project, module, pri, desc, estStarted, deadline, mailto, team, teamEstimate, multiple, uid, storyID, moduleID, copyTaskID, copyTodoID, teamSource | name, assignedTo, type, estStarted, deadline | object |
| tasks | GET | /tasks/:id | task | api/v1/entries/task.php | 读取 task 详情或子资源，源码调用 task.view | id | tab | - | - | object |
| tasks | PUT | /tasks/:id | task | api/v1/entries/task.php | 更新 task，源码调用 task.edit | id | - | name, type, mode, desc, assignedTo, pri, estimate, left, consumed, story, parent, execution, module, closedReason, status, estStarted, deadline, team, teamEstimate, teamConsumed, teamLeft, multiple, mailto, uid, teamSource, finishedBy, finishedDate | - | object |
| tasks | DELETE | /tasks/:id | task | api/v1/entries/task.php | 删除 task，源码调用 task.delete | id | - | - | - | success-message |
| tasks | POST | /tasks/:id/assignto | taskAssignTo | api/v1/entries/taskassignto.php | 执行 taskAssignTo 动作 task.assignTo，源码调用 task.assignTo | id | - | assignedTo, comment, left | assignedTo | object |
| tasks | POST | /tasks/:id/start | taskStart | api/v1/entries/taskstart.php | 执行 taskStart 动作 task.start，源码调用 task.start | id | - | assignedTo, consumed, left, comment, realStarted | - | object |
| tasks | POST | /tasks/:id/pause | taskPause | api/v1/entries/taskpause.php | 执行 taskPause 动作 task.pause，源码调用 task.pause | id | - | comment | - | object |
| tasks | POST | /tasks/:id/restart | taskRestart | api/v1/entries/taskrestart.php | 执行 taskRestart 动作 task.restart，源码调用 task.restart | id | - | assignedTo, realStarted, consumed, left, comment | consumed, left | object |
| tasks | POST | /tasks/:id/finish | taskFinish | api/v1/entries/taskfinish.php | 执行 taskFinish 动作 task.finish，源码调用 task.finish | id | - | assignedTo, realStarted, finishedDate, comment, currentConsumed, consumed | currentConsumed, realStarted, finishedDate | object |
| tasks | POST | /tasks/:id/close | taskClose | api/v1/entries/taskclose.php | 执行 taskClose 动作 task.close，源码调用 task.close | id | - | comment | - | object |
| tasks | GET | /tasks/:id/estimate | taskRecordEstimate | api/v1/entries/taskrecordestimate.php | 读取 taskRecordEstimate 详情或子资源，源码调用 effort.createForObject / task.recordWorkhour | id | - | - | - | object; effort |
| tasks | POST | /tasks/:id/estimate | taskRecordEstimate | api/v1/entries/taskrecordestimate.php | 执行 taskRecordEstimate 动作 task.recordWorkhour，源码调用 task.recordWorkhour | id | - | date, consumed, left, work | - | object |
| tasks | POST | /tasks/:id/active | taskActive | api/v1/entries/taskactive.php | 执行 taskActive 动作 task.activate，源码调用 task.activate | id | - | assignedTo, team, teamSource, teamEstimate, teamConsumed, teamLeft, left, mode, multiple, comment | - | object |
| users | GET | /users | users | api/v1/entries/users.php | 查询 user 列表或集合 | - | full, fileds, type, limit, page, browse, order | - | - | object-with-list; account, realname, page, total, limit, users |
| users | POST | /users | users | api/v1/entries/users.php | 执行 user 动作 user.create，源码调用 user.create | - | - | type, dept, account, password, visions, realname, join, role, email, commiter, gender, group, passwordStrength, password1, password2, verifyPassword, passwordLength | account, gender, password1, realname | object |
| users | GET | /users/:id | user | api/v1/entries/user.php | 读取 user 详情或子资源，源码调用 user.profile / project.ajaxGetDropMenu / my.execution / execution.ajaxGetDropMenu / my.task / my.bug / my.todo / my.story / my.issue / my.risk / my.myMeeting | id | fields, type, order, total, limit, page, date | - | - | object-with-list; code, name, total, products, projects, executions, tasks, bugs |
| users | PUT | /users/:id | user | api/v1/entries/user.php | 更新 user，源码调用 user.edit | id | - | dept, realname, role, join, type, visions, mobile, phone, qq, dingding, weixin, skype, whatsapp, slack, address, email, commiter, gender, `groups`, passwordStrength, locked, fails, birthday, group, password, account, password1, password2, passwordLength, verifyPassword | - | object |
| users | DELETE | /users/:id | user | api/v1/entries/user.php | 删除 user，源码调用 user.delete | id | - | verifyPassword | - | success-message |
| user | GET | /user | user | api/v1/entries/user.php | 查询 user 列表或集合，源码调用 user.profile / project.ajaxGetDropMenu / my.execution / execution.ajaxGetDropMenu / my.task / my.bug / my.todo / my.story / my.issue / my.risk / my.myMeeting | - | fields, type, order, total, limit, page, date | - | - | object-with-list; code, name, total, products, projects, executions, tasks, bugs |
| user | PUT | /user | user | api/v1/entries/user.php | 更新 user，源码调用 user.edit | - | - | dept, realname, role, join, type, visions, mobile, phone, qq, dingding, weixin, skype, whatsapp, slack, address, email, commiter, gender, `groups`, passwordStrength, locked, fails, birthday, group, password, account, password1, password2, passwordLength, verifyPassword | - | object |
| user | DELETE | /user | user | api/v1/entries/user.php | 删除 user，源码调用 user.delete | - | - | verifyPassword | - | success-message |
| programs | GET | /programs | programs | api/v1/entries/programs.php | 查询 program 列表或集合，源码调用 program.browse | - | showClosed, mergeChildren, fields, status, order | - | - | object-with-list; programs |
| programs | POST | /programs | programs | api/v1/entries/programs.php | 执行 program 动作 program.create，源码调用 program.create | - | - | name, PM, budget, budgetUnit, desc, begin, end, acl, whitelist, parent | name, begin, end | object |
| programs | GET | /programs/:id | program | api/v1/entries/program.php | 读取 program 详情或子资源 | id | - | - | - | object |
| programs | PUT | /programs/:id | program | api/v1/entries/program.php | 更新 program，源码调用 program.edit | id | - | name, PM, budget, budgetUnit, desc, parent, begin, end, realBegan, realEnd, acl, whitelist | - | object |
| programs | DELETE | /programs/:id | program | api/v1/entries/program.php | 删除 program，源码调用 program.delete | id | - | - | - | success-message |
| programs | GET | /programs/:id/stakeholders | stakeholders | api/v1/entries/stakeholders.php | 读取 stakeholder 详情或子资源，源码调用 program.stakeholder | id | program, order, limit, page, withUser | - | - | unknown |
| programs | POST | /programs/:id/stakeholders | stakeholders | api/v1/entries/stakeholders.php | 执行 stakeholder 动作 project.create，源码调用 project.create | id | - | name, begin, end, products, code, acl, program, whitelist, PM, model, parent | name, code, begin, end, products | object |
| products | GET | /products/:id/issues | productIssues | api/v1/entries/productissues.php | 读取 productIssue 详情或子资源 | id | status, search, page, limit, order, labels | - | - | object-with-list; page, total, limit, issues, id, type, order, status |
| projects | GET | /projects/:id/issues | issues | api/v1/entries/issues.php | 读取 issue 详情或子资源，源码调用 my.issue / issue.browse | id | type, order, total, limit, page | - | - | object-with-list; page, total, limit, issues |
| projects | POST | /projects/:id/issues | issues | api/v1/entries/issues.php | 执行 issue 动作 issue.create，源码调用 issue.create | id | - | type, title, severity, pri, assignedTo, deadline, desc | type, title, severity | object |
| issues | GET | /issues | issues | api/v1/entries/issues.php | 查询 issue 列表或集合，源码调用 my.issue / issue.browse | - | type, order, total, limit, page | - | - | object-with-list; page, total, limit, issues |
| issues | POST | /issues | issues | api/v1/entries/issues.php | 执行 issue 动作 issue.create，源码调用 issue.create | - | - | type, title, severity, pri, assignedTo, deadline, desc | type, title, severity | object |
| issues | GET | /issues/:id | issue | api/v1/entries/issue.php | 读取 issue 详情或子资源，源码调用 issue.view | id | - | - | - | object; issueID |
| issues | PUT | /issues/:id | issue | api/v1/entries/issue.php | 更新 issue，源码调用 issue.edit | id | - | type, title, severity, pri, assignedTo, deadline, desc | - | object |
| issues | DELETE | /issues/:id | issue | api/v1/entries/issue.php | 删除 issue，源码调用 issue.delete | id | - | - | - | success-message |
| todos | GET | /todos | todos | api/v1/entries/todos.php | 查询 todo 列表或集合，源码调用 my.todo | - | type, userID, status, order, total, limit, page | - | - | object-with-list; page, total, limit, todos |
| todos | POST | /todos | todos | api/v1/entries/todos.php | 执行 todo 动作 todo.create，源码调用 todo.create | - | - | name, desc, begin, end, private, date, type, status, pri | name | object |
| todos | GET | /todos/:id | todo | api/v1/entries/todo.php | 读取 todo 详情或子资源，源码调用 todo.view | id | from | - | - | object |
| todos | PUT | /todos/:id | todo | api/v1/entries/todo.php | 更新 todo，源码调用 todo.edit | id | - | date, type, name, pri, desc, status, begin, end, private, objectID | - | object |
| todos | DELETE | /todos/:id | todo | api/v1/entries/todo.php | 删除 todo，源码调用 todo.delete | id | - | - | - | success-message |
| todos | GET | /todos/:id/finish | todoFinish | api/v1/entries/todofinish.php | 读取 todoFinish 详情或子资源，源码调用 todo.finish | id | - | - | - | object |
| todos | GET | /todos/:id/activate | todoActivate | api/v1/entries/todoactivate.php | 读取 todoActivate 详情或子资源，源码调用 todo.activate | id | - | - | - | object |
| projects | GET | /projects/:id/builds | builds | api/v1/entries/builds.php | 读取 build 详情或子资源，源码调用 projectbuild.browse | id | project, type, param, order | - | - | object-with-list; total, builds |
| projects | POST | /projects/:id/builds | builds | api/v1/entries/builds.php | 执行 build 动作 build.create，源码调用 build.create | id | project | execution, product, name, builder, date, scmPath, filePath, desc, branch, project | execution, product, name, builder, date | object |
| executions | GET | /executions/:id/builds | executionBuilds | api/v1/entries/executionbuilds.php | 读取 executionBuild 详情或子资源，源码调用 execution.build | id | execution, status, param, order | - | - | object-with-list; total, builds |
| builds | GET | /builds | builds | api/v1/entries/builds.php | 查询 build 列表或集合，源码调用 projectbuild.browse | - | project, type, param, order | - | - | object-with-list; total, builds |
| builds | POST | /builds | builds | api/v1/entries/builds.php | 执行 build 动作 build.create，源码调用 build.create | - | project | execution, product, name, builder, date, scmPath, filePath, desc, branch, project | execution, product, name, builder, date | object |
| builds | GET | /builds/:id | build | api/v1/entries/build.php | 读取 build 详情或子资源，源码调用 build.view | id | - | - | - | object |
| builds | PUT | /builds/:id | build | api/v1/entries/build.php | 更新 build，源码调用 build.edit | id | - | execution, product, branch, name, builder, date, scmPath, filePath, desc | - | object |
| builds | DELETE | /builds/:id | build | api/v1/entries/build.php | 删除 build，源码调用 build.delete | id | - | - | - | success-message |
| products | GET | /products/:id/testcases | testcases | api/v1/entries/testcases.php | 读取 testcas 详情或子资源，源码调用 testcase.browse | id | product, status, branch, module, caseType, order, limit, page | - | - | object-with-list; page, total, limit, testcases |
| products | POST | /products/:id/testcases | testcases | api/v1/entries/testcases.php | 执行 testcas 动作 testcase.create，源码调用 testcase.create | id | product | module, type, stage, story, title, precondition, pri, product, steps, expects, stepType | title, type, pri, steps | object |
| projects | GET | /projects/:id/testcases | projectCases | api/v1/entries/projectcases.php | 读取 projectCas 详情或子资源，源码调用 project.testcase | id | project, product, branch, status, caseType, order, limit, page | - | - | object-with-list; page, total, limit, cases |
| executions | GET | /executions/:id/testcases | executionCases | api/v1/entries/executioncases.php | 读取 executionCas 详情或子资源，源码调用 execution.testcase | id | execution, product, branch, status, module, order, limit, page | - | - | object-with-list; page, total, limit, cases |
| executions | MISSING | /executions/:id/members | executionMembers | api/v1/entries/executionmembers.php | 缺少 entry 文件 | - | - | - | - | - |
| testcases | GET | /testcases | testcases | api/v1/entries/testcases.php | 查询 testcas 列表或集合，源码调用 testcase.browse | - | product, status, branch, module, caseType, order, limit, page | - | - | object-with-list; page, total, limit, testcases |
| testcases | POST | /testcases | testcases | api/v1/entries/testcases.php | 执行 testcas 动作 testcase.create，源码调用 testcase.create | - | product | module, type, stage, story, title, precondition, pri, product, steps, expects, stepType | title, type, pri, steps | object |
| testcases | GET | /testcases/:id | testcase | api/v1/entries/testcase.php | 读取 testcase 详情或子资源，源码调用 testcase.view | id | version | - | - | object |
| testcases | PUT | /testcases/:id | testcase | api/v1/entries/testcase.php | 更新 testcase，源码调用 testcase.edit | id | - | title, pri, story, type, stage, product, module, branch, precondition, script, uid, auto, steps, expects, stepType | - | object |
| testcases | DELETE | /testcases/:id | testcase | api/v1/entries/testcase.php | 删除 testcase，源码调用 testcase.delete | id | - | - | - | success-message |
| testcases | GET | /testcases/:id/results | testresults | api/v1/entries/testresults.php | 读取 testresult 详情或子资源，源码调用 testtask.results | id | version, runID | - | - | object-with-list; results |
| testcases | POST | /testcases/:id/results | testresults | api/v1/entries/testresults.php | 执行 testresult 动作 testtask.runCase，源码调用 testtask.runCase | id | case, testtask, version | case, version, result, real | - | object |
| products | GET | /products/:id/testsuites | testsuites | api/v1/entries/testsuites.php | 读取 testsuite 详情或子资源，源码调用 testsuite.browse | id | product, order, limit, page | - | - | object-with-list; page, total, limit, testsuites |
| products | POST | /products/:id/testsuites | testsuites | api/v1/entries/testsuites.php | 执行 testsuite 动作 testsuite.create，源码调用 testsuite.create | id | product | name, type, desc, product | name | object |
| testsuites | GET | /testsuites | testsuites | api/v1/entries/testsuites.php | 查询 testsuite 列表或集合，源码调用 testsuite.browse | - | product, order, limit, page | - | - | object-with-list; page, total, limit, testsuites |
| testsuites | POST | /testsuites | testsuites | api/v1/entries/testsuites.php | 执行 testsuite 动作 testsuite.create，源码调用 testsuite.create | - | product | name, type, desc, product | name | object |
| testsuites | GET | /testsuites/:id | testsuite | api/v1/entries/testsuite.php | 读取 testsuite 详情或子资源，源码调用 testsuite.view | id | order, limit, page | - | - | object |
| testsuites | DELETE | /testsuites/:id | testsuite | api/v1/entries/testsuite.php | 删除 testsuite，源码调用 testsuite.delete | id | - | - | - | success-message |
| projects | GET | /projects/:projectID/testtasks | testtasks | api/v1/entries/testtasks.php | 读取 testtask 详情或子资源，源码调用 testtask.browse | projectID | product, branch, status, order, total, limit, page, begin, end | - | - | object-with-list; page, total, limit, testtasks |
| projects | POST | /projects/:projectID/testtasks | testtasks | api/v1/entries/testtasks.php | 执行 testtask 动作 testtask.create，源码调用 testtask.create | projectID | project | product, execution, build, name, begin, end, owner, type, pri, status, desc | name, begin, end | object |
| testtasks | GET | /testtasks | testtasks | api/v1/entries/testtasks.php | 查询 testtask 列表或集合，源码调用 testtask.browse | - | product, branch, status, order, total, limit, page, begin, end | - | - | object-with-list; page, total, limit, testtasks |
| testtasks | POST | /testtasks | testtasks | api/v1/entries/testtasks.php | 执行 testtask 动作 testtask.create，源码调用 testtask.create | - | project | product, execution, build, name, begin, end, owner, type, pri, status, desc | name, begin, end | object |
| testtasks | GET | /testtasks/:id | testtask | api/v1/entries/testtask.php | 读取 testtask 详情或子资源，源码调用 testtask.cases | id | order, total, limit, page | - | - | object |
| testtasks | DELETE | /testtasks/:id | testtask | api/v1/entries/testtask.php | 删除 testtask，源码调用 testtask.delete | id | - | - | - | success-message |
| projects | GET | /projects/:projectID/risks | risks | api/v1/entries/risks.php | 读取 risk 详情或子资源，源码调用 my.risk / risk.browse | projectID | type, order, total, limit, page | - | - | object-with-list; page, total, limit, risks |
| projects | POST | /projects/:projectID/risks | risks | api/v1/entries/risks.php | 执行 risk 动作 risk.create，源码调用 risk.create | projectID | - | source, name, category, strategy, status, impact, probability, rate, identifiedDate, plannedClosedDate, actualClosedDate, resolvedBy, assignedTo, prevention, remedy, resolution, pri | name | object |
| risks | GET | /risks | risks | api/v1/entries/risks.php | 查询 risk 列表或集合，源码调用 my.risk / risk.browse | - | type, order, total, limit, page | - | - | object-with-list; page, total, limit, risks |
| risks | POST | /risks | risks | api/v1/entries/risks.php | 执行 risk 动作 risk.create，源码调用 risk.create | - | - | source, name, category, strategy, status, impact, probability, rate, identifiedDate, plannedClosedDate, actualClosedDate, resolvedBy, assignedTo, prevention, remedy, resolution, pri | name | object |
| risks | GET | /risks/:id | risk | api/v1/entries/risk.php | 读取 risk 详情或子资源，源码调用 risk.view | id | - | - | - | object |
| risks | PUT | /risks/:id | risk | api/v1/entries/risk.php | 更新 risk，源码调用 risk.edit | id | - | source, name, category, strategy, status, impact, probability, rate, identifiedDate, plannedClosedDate, actualClosedDate, resolvedBy, assignedTo, prevention, remedy, resolution | - | object |
| risks | DELETE | /risks/:id | risk | api/v1/entries/risk.php | 删除 risk，源码调用 risk.delete | id | - | - | - | success-message |
| projects | GET | /projects/:id/meetings | meetings | api/v1/entries/meetings.php | 读取 meeting 详情或子资源，源码调用 meeting.browse | id | project, status, order, limit, page | - | - | object-with-list; page, total, limit, meetings |
| projects | POST | /projects/:id/meetings | meetings | api/v1/entries/meetings.php | 执行 meeting 动作 risk.create，源码调用 risk.create | id | - | source, name, category, strategy, status, impact, probability, rate, identifiedDate, plannedClosedDate, actualClosedDate, resolvedBy, assignedTo, prevention, remedy, resolution, pri | name | object |
| meetings | GET | /meetings | meetings | api/v1/entries/meetings.php | 查询 meeting 列表或集合，源码调用 meeting.browse | - | project, status, order, limit, page | - | - | object-with-list; page, total, limit, meetings |
| meetings | POST | /meetings | meetings | api/v1/entries/meetings.php | 执行 meeting 动作 risk.create，源码调用 risk.create | - | - | source, name, category, strategy, status, impact, probability, rate, identifiedDate, plannedClosedDate, actualClosedDate, resolvedBy, assignedTo, prevention, remedy, resolution, pri | name | object |
| meetings | MISSING | /meetings/:id | meeting | api/v1/entries/meeting.php | 缺少 entry 文件 | - | - | - | - | - |
| departments | GET | /departments | departments | api/v1/entries/departments.php | 查询 department 列表或集合 | - | - | - | - | object |
| departments | GET | /departments/:id | department | api/v1/entries/department.php | 读取 department 详情或子资源 | id | - | - | - | object |
| departments | PUT | /departments/:id | department | api/v1/entries/department.php | 更新 department，源码调用 dept.edit | id | - | parent, name, manager | name | object |
| departments | DELETE | /departments/:id | department | api/v1/entries/department.php | 删除 department，源码调用 dept.delete | id | - | - | - | success-message |
| doclibs | GET | /doclibs | doclibs | api/v1/entries/doclibs.php | 查询 doclib 列表或集合 | - | type, objectID, extra, appendLibs | - | - | object-with-list; libs |
| doclibs | GET | /doclibs/:id | docs | api/v1/entries/docs.php | 读取 doc 详情或子资源 | id | lib | - | - | object-with-list; docs |
| docs | GET | /docs | docs | api/v1/entries/docs.php | 查询 doc 列表或集合 | - | lib | - | - | object-with-list; docs |
| docs | GET | /docs/:id | doc | api/v1/entries/doc.php | 读取 doc 详情或子资源，源码调用 doc.view | id | tab | - | - | object |
| docs | PUT | /docs/:id | doc | api/v1/entries/doc.php | 更新 doc，源码调用 story.edit | id | - | type, parent | - | success-message |
| docs | DELETE | /docs/:id | doc | api/v1/entries/doc.php | 删除 doc，源码调用 story.delete | id | - | - | - | success-message |
| repos | GET | /repos | repos | api/v1/entries/repos.php | 查询 repo 列表或集合，源码调用 repo.maintain | - | repoUrl, order, limit, page | - | - | object-with-list; page, total, limit, repos |
| repos | GET | /repos/rules | reporules | api/v1/entries/reporules.php | 查询 reporule 列表或集合，源码调用 repo.ajaxGetRules | - | - | - | - | object |
| jobs | GET | /jobs | jobs | api/v1/entries/jobs.php | 查询 job 列表或集合，源码调用 job.browse | - | pipeline, order, limit, page, engine | - | - | object-with-list; page, total, limit, jobs |
| mr | POST | /mr | mr | api/v1/entries/mr.php | 执行 mr 动作 mr.create，源码调用 mr.create | - | - | repoID, jobID, sourceBranch, targetBranch, diffs, mergeStatus | - | object |
| modules | GET | /modules | modules | api/v1/entries/modules.php | 查询 module 列表或集合，源码调用 tree.browsetask / tree.browse | - | type, id | - | - | object-with-list; modules |
| reports | GET | /reports | reports | api/v1/entries/reports.php | 查询 report 列表或集合 | - | fields, dept, account, year | - | - | object |
| host | POST | /host/heartbeat | hostHeartbeat | api/v1/entries/hostheartbeat.php | 执行 hostHeartbeat 动作 heartbeat | - | - | - | - | success-message; vnc, zap, ztf, zd, ssh, status, extranet, heartbeat |
| host | POST | /host/submitResult | hostSubmit | api/v1/entries/hostsubmit.php | 执行 hostSubmit 动作 submitResult | - | - | - | - | success-message; status |
| ztf | POST | /ztf/submitResult | ztfSubmit | api/v1/entries/ztfsubmit.php | 执行 ztfSubmit 动作 submitResult | - | - | - | - | success-message |
| z | GET | /z/folders | zfolders | api/v1/entries/zfolders.php | 查询 zfolder 列表或集合 | - | - | - | - | object-with-list; id, parentID, storeID, name, type, size, createdTime, accessedTime |
| z | GET | /z/folders/:id | zfolder | api/v1/entries/zfolder.php | 读取 zfolder 详情或子资源 | id | - | - | - | object-with-list; id, parentID, storeID, name, type, size, createdTime, accessedTime |
| z | GET | /z/files/:id | zfile | api/v1/entries/zfile.php | 读取 zfile 详情或子资源 | id | - | - | - | object |
| z | GET | /z/files/:id/content | zfileContent | api/v1/entries/zfilecontent.php | 读取 zfileContent 详情或子资源 | id | - | - | - | unknown |
| gitlab | POST | /gitlab/webhook | gitlabWebhook | api/v1/entries/gitlabwebhook.php | 执行 gitlabWebhook 动作 user.login，源码调用 user.login | - | repoID | - | - | unknown |
| ciresults | POST | /ciresults | ciresults | api/v1/entries/ciresults.php | 执行 ciresult 动作 ci.commitResult，源码调用 ci.commitResult | - | - | - | - | success-message |
