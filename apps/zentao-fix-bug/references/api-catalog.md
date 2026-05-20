# REST v1 Catalog Use

## Why This Matters

The ZenTao REST v1 catalog has many routes. Do not load or memorize the whole catalog. Query it narrowly and let returned method metadata drive the call.

Current source-derived catalog shape:

- 142 total routes.
- 135 implemented routes.
- 7 routes marked missing entry.
- Route details are grouped by `route.methods[]`; field details live at method level.

## Search Pattern

Use `zentao_search_api` before `zentao_call_api` when the route is not already known.

Examples:

```json
{ "category": "bugs", "method": "POST", "query": "resolve", "implementedOnly": true, "limit": 10 }
```

```json
{ "category": "tasks", "method": "POST", "query": "finish", "implementedOnly": true, "limit": 10 }
```

```json
{ "query": "assignedTo comment", "method": "POST", "implementedOnly": true, "limit": 20 }
```

## Read Method Metadata

After search, select the method object matching the intended HTTP method and inspect:

- `pathParams`: required path parameter names.
- `pathParamDetails`: meaning and source of each path parameter.
- `queryParamDetails`: query names, sources, and defaults.
- `bodyFieldDetails`: body fields and whether each is required.
- `requiredFields`: fields ZenTao requires for create/action calls.
- `responseShape`: likely response fields and list containers.
- `writeEffect`: whether the route reads, creates, updates, deletes, or runs an action.
- `usageHints`: source-derived hints and safety reminders.

## Runtime Guards

`requiredFields` is extracted from request/form validation and may not include every runtime guard in entry code. A route can still reject missing query/path context with messages such as `Need product id.`.

Treat these patterns as conditional requirements:

- Browse or create routes with query params like `product`, `project`, or `execution` defaulting to `0` usually need that context.
- Prefer parent routes with explicit path params, such as `/products/:id/bugs`, over unscoped variants like `/bugs`.
- If the route summary says it calls a product/project/execution browse method, make sure the corresponding ID is available before calling.
- When a 400 says `Need ... id.`, do not retry the same request. Discover the parent resource, then call the scoped route or provide the required query.

Known example: `GET /bugs` is implemented but requires `query.product`; it is not a global Bug list. For current-user work, prefer `zentao_list_my_work({})`; for product scope, prefer `zentao_list_bugs({ scope: "product", id })` or `GET /products/:id/bugs`.

## Call Pattern

Pass the catalog template path, not the concrete URL:

```json
{
  "method": "POST",
  "path": "/bugs/:id/resolve",
  "pathParams": { "id": 123 },
  "body": { "resolution": "fixed", "comment": "..." },
  "dryRun": true
}
```

Do not pass `/api.php/v1/bugs/123/resolve` or `/bugs/123/resolve` as `path`. The tool interpolates path params from the catalog template.

## Write Safety

- Use `dryRun=true` first for all non-GET calls.
- A real POST, PUT, PATCH, or DELETE requires `ZENTAO_ALLOW_ALL_REST_WRITE=true`.
- A route present in the catalog but missing an entry returns `API_ROUTE_NOT_IMPLEMENTED`; do not call legacy fallbacks.
