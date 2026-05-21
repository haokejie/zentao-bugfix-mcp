# ZenTao Bugfix MCP stdio / 禅道 Bug 修复 MCP stdio

English | [中文](README.md)

**English**

`zentao-bugfix-mcp` is the local stdio MCP package for AI-assisted ZenTao Bug fixing workflows. It is designed for local AI clients such as Codex, Cursor, Claude Code, and any MCP client that can start a subprocess and talk MCP JSON-RPC over stdio.

Use this package when an AI coding agent needs to read ZenTao Bugs, inspect source-derived REST v1 API metadata, download attachments, and perform controlled REST v1 calls while the actual code changes, verification, and commits happen in the target business repository.

**中文**

`zentao-bugfix-mcp` 是面向 AI 辅助禅道 Bug 修复流程的本地 stdio MCP 包。它适用于 Codex、Cursor、Claude Code，以及所有能够启动子进程并通过 stdio 进行 MCP JSON-RPC 通信的 MCP 客户端。

当 AI 编码 Agent 需要读取禅道 Bug、查询从源码生成的 REST v1 API 元数据、下载附件，或执行受控 REST v1 调用时，使用这个包。实际的代码定位、文件修改、验证和提交仍然由调用方 Agent 在目标业务仓库中完成。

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

## Architecture

The stdio package is intentionally thin. It owns the local process entry and MCP transport, while shared tool registration and ZenTao behavior live in workspace packages:

```text
AI MCP client
  -> zentao-bugfix-mcp binary
  -> apps/mcp-stdio/src/main.ts
  -> @modelcontextprotocol/sdk StdioServerTransport
  -> @zentao-bugfix/mcp-tools
       createMcpServer()
       registerTools()
  -> @zentao-bugfix/zentao-core
       ReloadableZentaoRuntime
       ZentaoService
       ZentaoClient
       local REST v1 catalog
       workflow guide data
  -> ZenTao REST v1: ${ZENTAO_BASE_URL}/api.php/v1
```

Package boundaries:

| Area | Location | Responsibility |
| --- | --- | --- |
| stdio MCP package | `apps/mcp-stdio` | Published npm package, CLI binary, stdio transport, smoke test |
| MCP tool registration | `packages/mcp-tools` | MCP server creation, tool schemas, safe result envelope, tool call observer hook |
| ZenTao core runtime | `packages/zentao-core` | Config loading, auth, REST v1 client, catalog lookup, normalizers, attachment handling, workflow guide lookup |
| REST v1 catalog data | `packages/zentao-core/data/zentao-api-v1-catalog.json` | Generated route metadata from ZenTao 22.1 source |
| HTTP MCP server | `apps/mcp-http` | Separate Streamable HTTP MCP deployment target |
| Debug and web UI | `apps/debug-api`, `apps/web`, `apps/admin-web` | Local REST explorer, development UI, and online admin console |

The stdio server does not directly implement business-specific code fixes. It exposes ZenTao context and controlled API access to the caller agent; the caller agent remains responsible for locating code, editing files, running tests, and committing changes in the target repository.

## Install and Run

Use with `npx`:

```bash
npx zentao-bugfix-mcp
```

Install globally:

```bash
npm install -g zentao-bugfix-mcp
zentao-bugfix-mcp
```

Run from this workspace during development:

```bash
pnpm install
pnpm build:stdio
node apps/mcp-stdio/bin/zentao-bugfix-mcp.js
```

Run only this package:

```bash
pnpm --filter zentao-bugfix-mcp build
pnpm --filter zentao-bugfix-mcp start
```

## MCP Client Configuration

After global installation, call the bin directly:

```json
{
  "mcpServers": {
    "zentao-bugfix": {
      "command": "zentao-bugfix-mcp",
      "env": {
        "ZENTAO_BASE_URL": "http://<zentao-host>",
        "ZENTAO_ACCOUNT": "<zentao-account>",
        "ZENTAO_PASSWORD": "<zentao-password>",
        "ZENTAO_TOKEN": "",
        "ZENTAO_ALLOW_ALL_REST_WRITE": "false"
      }
    }
  }
}
```

Some clients, such as ccs, require `type: "stdio"` and start the package through `npx`:

```json
{
  "mcpServers": {
    "zentao-bugfix": {
      "type": "stdio",
      "command": "npx",
      "args": ["zentao-bugfix-mcp"],
      "env": {
        "ZENTAO_BASE_URL": "http://<zentao-host>",
        "ZENTAO_ACCOUNT": "<zentao-account>",
        "ZENTAO_PASSWORD": "<zentao-password>",
        "ZENTAO_TOKEN": "",
        "ZENTAO_ALLOW_ALL_REST_WRITE": "false"
      }
    }
  }
}
```

The example above targets the current internal development test environment. Keep `ZENTAO_ALLOW_ALL_REST_WRITE` disabled outside trusted test environments unless the client is explicitly allowed to perform real non-GET REST calls.

For local source development, point the client to the repository binary after building:

```json
{
  "mcpServers": {
    "zentao-bugfix": {
      "command": "node",
      "args": ["/Users/zoujunkun/study/zentao-bugfix-mcp/apps/mcp-stdio/bin/zentao-bugfix-mcp.js"],
      "env": {
        "ZENTAO_BASE_URL": "http://<zentao-host>",
        "ZENTAO_ACCOUNT": "<zentao-account>",
        "ZENTAO_PASSWORD": "<zentao-password>",
        "ZENTAO_TOKEN": "",
        "ZENTAO_ALLOW_ALL_REST_WRITE": "false"
      }
    }
  }
}
```

## Environment Variables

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
| `ZENTAO_ATTACHMENT_DIR` | No | Directory for downloaded attachments. Defaults to `/tmp/zentao-bugfix-mcp`. |

Authentication order:

1. Use `ZENTAO_TOKEN` if it is provided.
2. Otherwise call `POST /api.php/v1/tokens` with `ZENTAO_ACCOUNT` and `ZENTAO_PASSWORD`.

The test credentials shown in examples are only for the current internal development test environment. Do not use production, personal, or other environment credentials in committed docs, logs, or test records.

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

## Development

Useful commands from the workspace root:

```bash
pnpm typecheck
pnpm build:stdio
pnpm smoke:mcp
pnpm pack:stdio
```

Useful commands inside this package:

```bash
pnpm build
pnpm typecheck
pnpm smoke
```

The smoke test starts the built stdio server and lists the tools exposed through MCP.

## Related Documentation

- Workspace README: `../../README.md`
- Deployment notes: `../../docs/DEPLOYMENT.md`
- Development rules: `../../docs/DEVELOPMENT.md`
- Tool contract: `../../docs/TOOL_CONTRACT.md`
- Generated REST v1 catalog docs: `../../docs/ZENTAO_API_V1.md`
