# MCP Tools

## Scenario Tools

- `zentao_health_check`: read configuration, authentication state, catalog stats, write switches, and attachment directory.
- `zentao_list_bugs`: list Bugs by `product`, `project`, or `execution` scope. It enforces configured allowlists.
- `zentao_list_my_work`: list current-user work via `/user?fields=...`. With no arguments it returns Bugs assigned to the current user and does not require product, project, or execution IDs.
- `zentao_get_bug`: read one Bug and return normalized `summary` plus raw ZenTao fields.
- `zentao_download_file`: download or expose a Bug attachment. stdio returns `localPath`; HTTP MCP returns a short-lived signed URL.
- `zentao_add_bug_comment`: prepare a standalone Bug comment dry-run. Current REST v1 `/comments` lacks an entry, so this tool must not be treated as a real comment writer.
- `zentao_confirm_bug`: confirm a Bug through the REST v1 confirm action. It defaults to dry-run and needs `ZENTAO_ALLOW_CONFIRM_BUG=true` for real writes.
- `zentao_resolve_bug`: resolve a Bug through the REST v1 resolve action. It defaults to dry-run, requires verification text, and needs `ZENTAO_ALLOW_RESOLVE_BUG=true` for real writes.

## Catalog Tools

- `zentao_search_api`: search the local REST v1 catalog without touching ZenTao. Use it before unfamiliar routes.
- `zentao_call_api`: call a cataloged REST v1 route. GET is normally allowed; non-GET real execution needs `ZENTAO_ALLOW_ALL_REST_WRITE=true`.
- `zentao_get_workflow_guide`: retrieve these workflow guide modules for clients that installed only the MCP server and did not install this Codex skill.

## Preference Order

1. Use scenario tools when they fit.
2. Use `zentao_search_api` to discover a route when scenario tools do not fit.
3. Use `zentao_call_api` with the catalog route template and method metadata.

For Bug lists, choose by viewpoint:

- Current user / my work: `zentao_list_my_work`.
- Product, project, or execution scope: `zentao_list_bugs`.

## Tool Envelope

Tools return a JSON text envelope:

```ts
{
  ok: boolean,
  data?: unknown,
  error?: { code: string, message: string, detail?: unknown },
  meta: { source: "zentao-rest-v1" | "zentao-local-catalog", fetchedAt: string }
}
```

Always inspect `ok`. On failure, use `error.code` to decide whether to retry, switch route, or stop.
