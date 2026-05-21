# Write Actions

## Default Position

ZenTao writes are opt-in. Do not assign, resolve, close, delete, or update a Bug unless the user explicitly asks for that state change.

## Required Sequence

1. Use `zentao_search_api` to confirm the route is implemented and to read the method fields.
2. Build the request with catalog template `path`, `pathParams`, `query`, and `body`.
3. Call `zentao_call_api` with `dryRun=true`.
4. Inspect the dry-run request summary.
5. Execute the real call only when the user requested it and the environment switch allows it.

## Switches

- Generic non-GET REST execution through `zentao_call_api` requires `ZENTAO_ALLOW_ALL_REST_WRITE=true`.
- Scenario write tools use action-specific switches, such as `ZENTAO_ALLOW_CONFIRM_BUG=true` and `ZENTAO_ALLOW_RESOLVE_BUG=true`.
- `zentao_add_bug_comment` is dry-run only in the current catalog because `/comments` has no entry.

## Bug State Changes

- Assign only when the user provides or approves the assignee.
- Confirm only when the user explicitly asks to mark the Bug confirmed.
- Resolve only after a code fix and verification result exist; prefer `zentao_resolve_bug` so the verification is included in the action comment.
- Close only when the user explicitly asks and project policy permits closing from the Agent.
- Include `comment` in action body only when the catalog method exposes it.

## Writeback Report

Use this shape for a Bug action comment or user-facing report:

```text
Bug ID:
Repository:
Branch:
Change summary:
Verification:
Risks or unfinished work:
```

Do not claim a write succeeded unless the real tool call returned `ok: true`.
