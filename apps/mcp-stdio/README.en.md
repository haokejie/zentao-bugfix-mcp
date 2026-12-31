# ZenTao Bugfix MCP stdio

English | [中文](README.md)

`zentao-bugfix-mcp` is the local stdio MCP package for AI-assisted ZenTao Bug fixing workflows. It is designed for local AI clients such as Codex, Cursor, Claude Code, and any MCP client that can start a subprocess and talk MCP JSON-RPC over stdio.

Use this package when an AI coding agent needs to read ZenTao Bugs, inspect source-derived REST v1 API metadata, download attachments, and perform controlled REST v1 calls while the actual code changes, verification, and commits happen in the target business repository.

## Capability Snapshot

- 11 MCP tools are registered by the stdio server.
- 142 REST v1 routes are cataloged from ZenTao 22.1 source code.
- 135 implemented REST v1 routes are callable through `zentao_call_api`.
- 7 routes are intentionally marked as missing entries and return `API_ROUTE_NOT_IMPLEMENTED`.
- 221 HTTP method entries are described in the catalog: 101 `GET`, 74 `POST`, 22 `PUT`, and 24 `DELETE`.
- The confirmed REST base path is `${ZENTAO_BASE_URL}/api.php/v1`.
- The API catalog is generated from ZenTao source, not from demo pages or handwritten examples.

## Registered Tools

| Tool | Purpose | Write behavior |
| --- | --- | --- |
| `zentao_health_check` | Check config, catalog status, authentication capability, and write switches. | Read-only |
| `zentao_get_workflow_guide` | Read built-in workflow guide topics for Bug fixing, API catalog usage, attachments, and write rules. | Read-only |
| `zentao_search_api` | Search the local REST v1 catalog without calling ZenTao. | Read-only |
| `zentao_call_api` | Call cataloged ZenTao REST v1 APIs with path params, query, body, and dry-run support. | Real non-GET calls require `ZENTAO_ALLOW_ALL_REST_WRITE=true` |
| `zentao_list_bugs` | List Bugs by product, project, or execution scope with normalized summaries and raw response data. | Read-only |
| `zentao_list_my_work` | Read the current user's ZenTao "My Work" list, defaulting to Bugs assigned to the current user. | Read-only |
| `zentao_get_bug` | Read a single Bug detail with normalized summary and raw response data. | Read-only |
| `zentao_download_file` | Download a ZenTao attachment into `ZENTAO_ATTACHMENT_DIR`. | Filesystem write limited to attachment directory |
| `zentao_add_bug_comment` | Prepare Bug comment write-back. The current REST v1 catalog has no `/comments` entry, so this remains dry-run. | Dry-run by default |
| `zentao_confirm_bug` | Confirm a Bug through `POST /bugs/:id/confirm`. | Dry-run by default; real writes require `ZENTAO_ALLOW_CONFIRM_BUG=true` |
| `zentao_resolve_bug` | Resolve a Bug through `POST /bugs/:id/resolve`. | Dry-run by default; real writes require `ZENTAO_ALLOW_RESOLVE_BUG=true` |

## Run the native executable

Use the path to the standalone Rust executable as the MCP command for the lowest process count. To use npm, install a tarball that contains your platform with `npm install -g ./zentao-bugfix-mcp-<version>.tgz`, then set the command to `zentao-bugfix-mcp`. No arguments are necessary.

```json
{
  "mcpServers": {
    "zenTao-mcp": {
      "command": "/absolute/path/to/zentao-bugfix-mcp",
      "args": [],
      "env": {
        "ZENTAO_BASE_URL": "https://zentao.example.com",
        "ZENTAO_TOKEN": "<token>"
      }
    }
  }
}
```

## Environment Variables

Pass variables through the host environment. The executable does not load `.env` automatically.

| Variable | Required | Purpose |
| --- | --- | --- |
| `ZENTAO_BASE_URL` | Yes | ZenTao site root. The server appends `/api.php/v1`. |
| `ZENTAO_TOKEN` | No | Existing ZenTao REST token. Used before account/password auth. |
| `ZENTAO_ACCOUNT` | No | Account used to request a token when `ZENTAO_TOKEN` is empty. |
| `ZENTAO_PASSWORD` | No | Password used with `ZENTAO_ACCOUNT`. |
| `ZENTAO_ALLOWED_PRODUCTS` | No | Optional comma-separated allowlist for product-scoped reads. |
| `ZENTAO_ALLOWED_PROJECTS` | No | Optional comma-separated allowlist for project-scoped reads. |
| `ZENTAO_ALLOWED_EXECUTIONS` | No | Optional comma-separated allowlist for execution-scoped reads. |
| `ZENTAO_ALLOW_CONFIRM_BUG` | No | Enables real Bug confirm calls through `zentao_confirm_bug`. |
| `ZENTAO_ALLOW_RESOLVE_BUG` | No | Enables real Bug resolve calls through `zentao_resolve_bug`. |
| `ZENTAO_ALLOW_ALL_REST_WRITE` | No | Enables real non-GET calls through `zentao_call_api`. |
| `ZENTAO_ATTACHMENT_DIR` | No | Directory for downloaded attachments. Defaults to `<temp>/zentao-bugfix-mcp`. |

Authentication order:

1. Use `ZENTAO_TOKEN` if it is provided.
2. Otherwise call `POST /api.php/v1/tokens` with `ZENTAO_ACCOUNT` and `ZENTAO_PASSWORD`.

Real URLs, accounts, passwords, and tokens belong only in ignored local configuration. Never place them in committed documentation, logs, or test records.

## Safety Model

The default design is read-first and catalog-gated:

- `zentao_call_api` only calls routes present in the generated REST v1 catalog.
- `GET` calls are allowed by default.
- `POST /tokens` is allowed for authentication.
- Other `POST`, `PUT`, `PATCH`, and `DELETE` calls require `ZENTAO_ALLOW_ALL_REST_WRITE=true`.
- Scenario write tools use their own switches, for example `ZENTAO_ALLOW_CONFIRM_BUG` and `ZENTAO_ALLOW_RESOLVE_BUG`.
- `dryRun=true` returns the prepared request without performing the write.
- Missing catalog entries return `API_ROUTE_NOT_IMPLEMENTED`; the server does not silently fall back to legacy endpoints.
- Attachment downloads are confined to `ZENTAO_ATTACHMENT_DIR`.
- The server never defaults to resolving, closing, or assigning Bugs.

[Source and build instructions](https://github.com/haokejie/zentao-bugfix-mcp)
