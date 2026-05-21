# zentao-bugfix-mcp

[中文](README.md) | English

An MCP Server for AI-assisted ZenTao Bug reading and code fixing workflows.

This project is initialized as a multi-application MCP project using TypeScript, `tsup`, and `pnpm workspace`. Its core goal is to let clients such as Codex, Cursor, and Claude Code safely read ZenTao Bugs, download attachments, and keep controlled entry points for later fix write-back.

## API Base Path

The REST v1 public base path has been confirmed from the ZenTao 22.1 source code:

```text
${ZENTAO_BASE_URL}/api.php/v1
```

If ZenTao is deployed under a subdirectory, `ZENTAO_BASE_URL` must be configured as the site root that includes that `webRoot`.

The basis is `www/api.php`, `framework/api/router.class.php`, `config/apiv1.php`, and `api/v1/entries/*.php` in the ZenTao source code. Before developing or adjusting MCP tools, you must read the ZenTao source code:

```text
/Users/zoujunkun/githubwork/zentaopms-zentaopms_22.1_20260413
```

That ZenTao source project is read-only for this repository: searching, reading, and local verification are allowed, but modifying, formatting, refactoring, committing, or writing any files is not allowed.

## Current Capabilities

Registered MCP tools:

| Tool | Description | Default permission |
| --- | --- | --- |
| `zentao_health_check` | Check configuration, catalog, authentication capability, and write switches | Read-only |
| `zentao_get_workflow_guide` | Read built-in Bug fixing and REST v1 usage guides by module | Read-only |
| `zentao_search_api` | Search the local REST v1 catalog without accessing ZenTao | Read-only |
| `zentao_call_api` | Call all implemented REST v1 APIs registered in the catalog | GET is available by default; writes require a switch |
| `zentao_list_bugs` | Read Bug lists by product, project, or execution scope | Read-only |
| `zentao_list_my_work` | Read the current user's "My Work" list; returns Bugs assigned to me by default | Read-only |
| `zentao_get_bug` | Read a single Bug detail | Read-only |
| `zentao_download_file` | Download ZenTao attachments into a temporary directory | Read-only |
| `zentao_add_bug_comment` | Prepare Bug comment write-back; currently dry-run by default | Writes require a switch |
| `zentao_confirm_bug` | Confirm a Bug through the REST v1 confirm action | Dry-run by default; real writes require a switch |
| `zentao_resolve_bug` | Resolve a Bug through the REST v1 resolve action | Dry-run by default; real writes require a switch |

Notes:

- `zentao_call_api` covers 135 implemented REST v1 routes from the source catalog; 7 routes without entries are registered only and return `API_ROUTE_NOT_IMPLEMENTED`.
- `zentao_get_workflow_guide` lets clients that only install the MCP load workflow, API catalog usage, Bug, attachment, and write operation rules on demand.
- `zentao_list_my_work` uses REST v1 `/user?fields=...` and does not require a product, project, or execution ID; `zentao_list_bugs` is still used for Bug lists with explicit scopes.
- `dryRun=true` always returns only a request summary and never calls ZenTao write APIs.
- `zentao_confirm_bug` requires `ZENTAO_ALLOW_CONFIRM_BUG=true` for real writes; `zentao_resolve_bug` requires `ZENTAO_ALLOW_RESOLVE_BUG=true`.
- Controlled internal testing can set `ZENTAO_ALLOW_ALL_REST_WRITE=true` in a local `.env` to execute real POST/PUT/DELETE requests; committed examples keep it disabled by default.
- `/comments` currently has no entry in the REST v1 catalog, so standalone comments stay in dry-run mode and do not use a legacy fallback.
- Attachments are written only into `ZENTAO_ATTACHMENT_DIR`, which defaults to `/tmp/zentao-bugfix-mcp`.

## Runtime Entries and Protocol Boundaries

- The official local MCP Server uses `stdio`. The application is `apps/mcp-stdio`, and the command is `pnpm start:mcp` or `pnpm start:stdio`. AI clients call the tools above through MCP JSON-RPC over stdio.
- The online MCP Server uses standard Streamable HTTP. The application is `apps/mcp-http`, the default entry is `http://127.0.0.1:4333/mcp`, and the command is `pnpm start:mcp-http`.
- Debug HTTP is only for local development, API debugging, and the Vue debug console. The application is `apps/debug-api`, and the command is `pnpm dev:http` or `pnpm start:http`. It reuses the same `ZentaoService`, but it is not an MCP protocol entry.
- The Vue/Vite frontend only calls local Debug HTTP endpoints, such as `GET /api/catalog/search` and `POST /api/rest/call`. It does not directly access ZenTao and does not store ZenTao tokens or passwords.
- The online admin console uses a separate Vue/Vite/Naive UI application. Its development entry is `pnpm dev:admin-web`, and it is used to configure ZenTao connections and inspect request logs.
- The Codex skill app is located at `apps/zentao-fix-bug`. Its module Markdown files are generated into `packages/zentao-core/data/workflow-guides.json` for `zentao_get_workflow_guide`.

## Installation and Development

```bash
pnpm install
pnpm typecheck
pnpm build:stdio
pnpm build:mcp-http
pnpm build:skill
pnpm build:web
```

MCP development watcher:

```bash
pnpm dev:mcp
```

Web frontend development:

```bash
pnpm dev:web
```

Debug HTTP service:

```bash
pnpm dev:http
```

Local MCP startup:

```bash
pnpm build:mcp
pnpm start:mcp
```

MCP CLI entry:

```bash
pnpm build:stdio
node apps/mcp-stdio/bin/zentao-bugfix-mcp.js
```

Debug HTTP CLI entry:

```bash
pnpm build:debug-api
node apps/debug-api/bin/zentao-bugfix-debug.js
```

Online MCP HTTP CLI entry:

```bash
pnpm build:mcp-http
node apps/mcp-http/bin/zentao-bugfix-mcp-http.js
```

Web frontend build:

```bash
pnpm build:web
```

Admin frontend build:

```bash
pnpm build:admin-web
```

Local HTTP MCP container build:

```bash
pnpm docker:build:mcp-http
pnpm docker:run:mcp-http
```

## Environment Variables

Refer to `apps/mcp-stdio/.env.example` and set runtime environment variables as needed:

```bash
ZENTAO_BASE_URL="http://<zentao-host>"
ZENTAO_ACCOUNT="<zentao-account>"
ZENTAO_PASSWORD="<zentao-password>"
ZENTAO_TOKEN=""

ZENTAO_ALLOWED_PRODUCTS=""
ZENTAO_ALLOWED_PROJECTS=""
ZENTAO_ALLOWED_EXECUTIONS=""

ZENTAO_ALLOW_WRITE_COMMENT="false"
ZENTAO_ALLOW_ASSIGN_BUG="false"
ZENTAO_ALLOW_CONFIRM_BUG="false"
ZENTAO_ALLOW_RESOLVE_BUG="false"
ZENTAO_ALLOW_CLOSE_BUG="false"
ZENTAO_ALLOW_ALL_REST_WRITE="false"

ZENTAO_ATTACHMENT_DIR="/tmp/zentao-bugfix-mcp"

ZENTAO_MCP_HTTP_HOST="127.0.0.1"
ZENTAO_MCP_HTTP_PORT="4333"
ZENTAO_MCP_HTTP_PATH="/mcp"
ZENTAO_MCP_HTTP_AUTH_TOKEN=""
ZENTAO_MCP_ALLOWED_ORIGINS=""
ZENTAO_MCP_FILE_DOWNLOAD_TOKEN_TTL_SECONDS="600"

ZENTAO_DATA_DIR="/tmp/zentao-bugfix-mcp-data"
ZENTAO_CONFIG_SECRET=""
ZENTAO_ADMIN_PASSWORD=""
ZENTAO_ADMIN_TOKEN=""
```

Authentication rules:

- `ZENTAO_TOKEN` is used first.
- If no token is provided, `ZENTAO_ACCOUNT` and `ZENTAO_PASSWORD` are used to call `POST /api.php/v1/tokens` and exchange for a token.
- Real integration URLs, accounts, and passwords should only be written to a local `.env` or the repository-root `SENSITIVE.local.md`.
- Controlled internal testing may temporarily enable `ZENTAO_ALLOW_ALL_REST_WRITE=true`; production, personal, or other environments should not enable it.

## Publishing the stdio npm Package

The stdio MCP npm package is `zentao-bugfix-mcp`. Its workspace directory is `apps/mcp-stdio`, and its CLI command is also `zentao-bugfix-mcp`.

From the repository root, run:

```bash
pnpm typecheck
pnpm pack:stdio
```

`pnpm pack:stdio` runs the stdio package `prepack` hook, builds the package, runs smoke, and writes the tarball to:

```text
release/zentao-bugfix-mcp-0.1.4.tgz
```

Run a publish dry-run first:

```bash
npm publish ./release/zentao-bugfix-mcp-0.1.4.tgz --dry-run
```

Then publish:

```bash
npm publish ./release/zentao-bugfix-mcp-0.1.4.tgz
```

Verify after publishing:

```bash
npm view zentao-bugfix-mcp version
npm install -g zentao-bugfix-mcp
zentao-bugfix-mcp
```

If npm reports that the version already exists, bump `apps/mcp-stdio/package.json` `version`, then run `pnpm pack:stdio` and `npm publish` again.

## MCP Configuration Example

It is recommended to install the stdio MCP package through npm first:

```bash
npm install -g zentao-bugfix-mcp
```

AI client configuration after global installation:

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

The example above disables real non-GET calls through `zentao_call_api` by default. If `ZENTAO_ALLOW_ALL_REST_WRITE=true` is not set, `zentao_call_api` can only execute real `GET` requests and the authentication `POST /tokens`; other `POST`, `PUT`, `PATCH`, and `DELETE` calls return `ZENTAO_REST_WRITE_FORBIDDEN`. For controlled internal testing, enable it explicitly in a local `.env`.

If the package has not been published to npm yet, install the local release package first:

```bash
npm install -g /Users/zoujunkun/study/zentao-bugfix-mcp/release/zentao-bugfix-mcp-0.1.4.tgz
```

During local source development, you can point directly to the CLI in the repository. Build it first:

```bash
pnpm build:stdio
```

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

## Documentation

- [docs/INDEX.md](docs/INDEX.md): Documentation index and reading order
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md): Requirement boundaries and acceptance criteria based on `api.php/v1`
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): MCP development conventions, source reading requirements, and verification workflow
- [docs/TOOL_CONTRACT.md](docs/TOOL_CONTRACT.md): Current MCP tool contract
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): stdio npm and HTTP MCP container deployment notes
- [docs/ZENTAO_API_V1.md](docs/ZENTAO_API_V1.md): REST v1 API catalog extracted from the ZenTao 22.1 source code
- [apps/zentao-fix-bug/SKILL.md](apps/zentao-fix-bug/SKILL.md): Optional Codex skill; the MCP also embeds the workflow guide from the same source

## Task Planning

- [task/README.md](task/README.md): Development task planning entry
- [task/PUBLISH_DEPLOYMENT_PLAN.md](task/PUBLISH_DEPLOYMENT_PLAN.md): Current multi-application split, stdio npm, and HTTP MCP container publishing tasks
- [task/HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md](task/HTTP_MCP_ATTACHMENT_DOWNLOAD_PLAN.md): HTTP MCP attachment download short URL and streaming proxy tasks

The validity of historical task documents is subject to the status table in [task/README.md](task/README.md).

## REST v1 Catalog Generation

`packages/zentao-core/data/zentao-api-v1-catalog.json` and `docs/ZENTAO_API_V1.md` are both generated by script. The data source is the ZenTao source code:

- Route table: `config/apiv1.php`
- Entry implementations: `api/v1/entries/*.php`
- Source root: `/Users/zoujunkun/githubwork/zentaopms-zentaopms_22.1_20260413`

The generated result contains routes, methods, entries, fields, required fields, path params, and the `summary`, `pathParamDetails`, `queryParamDetails`, `bodyFieldDetails`, `controllerCalls`, `modelCalls`, `responseShape`, `writeEffect`, and `usageHints` inferred from the source code. This information is used by `zentao_search_api`, `zentao_call_api`, Debug HTTP, and REST Explorer to help AI determine API usage, parameter sources, and response structures.

Do not manually edit the generated JSON or `docs/ZENTAO_API_V1.md`. To supplement API descriptions, update `packages/zentao-core/scripts/extract-zentao-api-v1.mjs` first, then regenerate:

```bash
node packages/zentao-core/scripts/extract-zentao-api-v1.mjs /Users/zoujunkun/githubwork/zentaopms-zentaopms_22.1_20260413
```
