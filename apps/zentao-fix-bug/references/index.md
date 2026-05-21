# Workflow Guide Index

Use this guide set when an Agent has access to the `zentao_*` MCP tools and needs to work with ZenTao Bugs or REST v1 routes.

## Topics

- `index`: this module map.
- `workflow-bugfix`: end-to-end Bug repair flow.
- `mcp-tools`: available MCP tools and when to prefer each one.
- `api-catalog`: how to use `zentao_search_api` and `zentao_call_api` without loading the full REST catalog.
- `api-bugs`: high-frequency Bug routes, my-work Bug lists, and Bug-specific rules.
- `api-context`: supporting product, project, execution, story, task, build, testcase, user, module, option, and required-field context.
- `write-actions`: safety rules for non-GET calls and Bug state changes.
- `attachments`: attachment download and handling rules.
- `failure-handling`: known missing routes and recovery patterns.

## Loading Rules

- Load `workflow-bugfix`, `mcp-tools`, and `api-bugs` for ordinary Bug fixing.
- Load `api-catalog` before any unfamiliar REST v1 call.
- Load `write-actions` before any POST, PUT, PATCH, or DELETE.
- Load `failure-handling` when a route is missing, a write is rejected, or the target API behavior is unclear.

## Non-Negotiables

- Process one Bug at a time.
- Prefer scenario tools over generic REST calls when they cover the job, including `zentao_confirm_bug` and `zentao_resolve_bug` for explicit Bug state actions.
- Use `dryRun=true` before every write.
- Do not assign, resolve, close, or delete unless the user explicitly asks.
- Do not scrape ZenTao pages or call legacy endpoints when REST v1 lacks an entry.
