# Bug APIs

## Prefer Scenario Tools

- Read one Bug with `zentao_get_bug({ bugId })`.
- List current-user work with `zentao_list_my_work({ mode: "bug" })`; omit arguments for Bugs assigned to the current user.
- List Bugs with `zentao_list_bugs({ scope, id, ...filters })`.
- Download Bug files with `zentao_download_file({ fileId, fileName })`.
- Confirm Bugs with `zentao_confirm_bug` when the user explicitly asks for confirmation.
- Resolve Bugs with `zentao_resolve_bug` after a code fix and verification result exist.

Use generic REST only when a scenario tool cannot express the required action.

## High-Frequency Bug Routes

These REST v1 routes are implemented in the current source-derived catalog:

```text
GET/POST    /bugs              requires query/body product; not a global Bug list
GET         /user?fields=bug   current-user my-work Bug list
GET/PUT/DELETE /bugs/:id
POST        /bugs/:id/close
POST        /bugs/:id/assign
POST        /bugs/:id/confirm
POST        /bugs/:id/resolve
POST        /bugs/:id/active
GET/POST    /bugs/:id/estimate
GET/POST    /products/:id/bugs
GET         /projects/:id/bugs
GET         /executions/:id/bugs
```

## Common Reads

- Product Bug list: prefer `zentao_list_bugs({ scope: "product", id })`; generic route is `GET /products/:id/bugs`.
- Project Bug list: prefer `zentao_list_bugs({ scope: "project", id })`; generic route is `GET /projects/:id/bugs`.
- Execution Bug list: prefer `zentao_list_bugs({ scope: "execution", id })`; generic route is `GET /executions/:id/bugs`.
- Current-user assigned Bug list: prefer `zentao_list_my_work({})`; generic route is `GET /user?fields=bug&type=assignedTo`.
- Bug detail: prefer `zentao_get_bug({ bugId })`; generic route is `GET /bugs/:id`.

## No Global Bug List

Do not call `GET /bugs` without `query.product`. In ZenTao 22.1, `api/v1/entries/bugs.php` requires a product ID for the `get` method and returns `Need product id.` when it is missing.

Use this lookup order for Bug lists:

1. If the request is about the current user's queue or lacks a product/project/execution scope, use `zentao_list_my_work` first.
2. If product/project/execution ID is known, use `zentao_list_bugs`.
3. If a scoped ID is required but missing, discover products/projects/executions with `zentao_call_api`.
4. Ask the user to choose when the parent list is large, or inspect only a small bounded subset.
5. Use generic `GET /bugs` only when you already have `query.product`.

For Bug creation, `POST /bugs` also needs a product from query or body. Prefer `POST /products/:id/bugs` or include `body.product`.

## Common Actions

Before any action, read `write-actions.md` and search the catalog for exact fields.

- Assign: `POST /bugs/:id/assign`; common fields include `assignedTo` and `comment`.
- Confirm: prefer `zentao_confirm_bug`; generic route is `POST /bugs/:id/confirm`.
- Resolve: prefer `zentao_resolve_bug`; generic route is `POST /bugs/:id/resolve`.
- Close: `POST /bugs/:id/close`; common fields include `comment`.
- Activate: `POST /bugs/:id/active`; common fields depend on catalog metadata.

## Comment Reality

Standalone `/comments` is marked missing in the current REST v1 catalog. `zentao_add_bug_comment` prepares a dry-run only. To include a note during a real Bug action, use the action route's own `comment` field if the catalog method exposes one.
