# zentao-bugfix-mcp

[中文](README.md) | English

An MCP Server for AI-assisted ZenTao Bug reading and code fixing workflows.

A single Rust executable serves local stdio clients, remote MCP clients and the two Vue applications. All 11 tools share the same definitions and permission checks.

## API Base Path

The REST v1 public base path has been confirmed from the ZenTao 22.1 source code:

```text
${ZENTAO_BASE_URL}/api.php/v1
```

If ZenTao is deployed under a subdirectory, `ZENTAO_BASE_URL` must be configured as the site root that includes that `webRoot`.

The basis is `www/api.php`, `framework/api/router.class.php`, `config/apiv1.php`, and `api/v1/entries/*.php` in the ZenTao source code. Before developing or adjusting MCP tools, prepare a local ZenTao 22.1 source tree and provide its directory as a command argument or through `ZENTAO_SOURCE_ROOT`; see "REST v1 Catalog Generation" below. That source tree is read-only for this repository: searching, reading, and local verification are allowed, but modifying, formatting, refactoring, committing, or writing files is not allowed.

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
- Controlled internal testing can set `ZENTAO_ALLOW_ALL_REST_WRITE=true` in the runtime environment to execute real POST/PUT/DELETE requests; committed examples keep it disabled by default.
- `/comments` currently has no entry in the REST v1 catalog, so standalone comments stay in dry-run mode and do not use a legacy fallback.
- Attachments are written only into `ZENTAO_ATTACHMENT_DIR`, which defaults to `<temp>/zentao-bugfix-mcp`.

## Quick start

Download and extract the archive for your platform from [GitHub Releases](https://github.com/haokejie/zentao-bugfix-mcp/releases), or build with Rust 1.95 or later. The executable includes the catalog and workflow guides. A direct launch needs neither npm nor Node.js.

```bash
cargo build --release --locked
./target/release/zentao-bugfix-mcp --version
```

With no arguments the process reads MCP on stdin. Use its absolute path as the client command. Replace placeholders using the host's private settings. Remove any old npx arguments when switching from npm.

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

## Running the services

| Command | Purpose |
| --- | --- |
| `zentao-bugfix-mcp stdio` | One process per connection. Exit on EOF. Download attachments into the local attachment directory |
| `zentao-bugfix-mcp http` | Shared HTTP service at `127.0.0.1:4333`. MCP at `/mcp`, admin at `/`, one-time file links |
| `zentao-bugfix-mcp debug` | Local development API at `127.0.0.1:4321` for the debug console |

Use Node.js and pnpm 10.33.0 for the frontends, client tests and packaging. Run `pnpm install --frozen-lockfile`, then `pnpm build:admin-web` before starting the admin site. For the debug console run `pnpm dev:web` alongside the debug service.

## Environment variables

The server reads environment variables from its parent process. It does not load `.env` automatically. Use the MCP client settings or inject the variables when launching the server.

```bash
ZENTAO_BASE_URL="https://zentao.example.com"
ZENTAO_ACCOUNT="your-account"
ZENTAO_PASSWORD="your-password"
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
- Real integration URLs, accounts, and passwords belong only in ignored local configuration. Never place them in README files, examples, logs, or committed files.
- Controlled internal testing may temporarily enable `ZENTAO_ALLOW_ALL_REST_WRITE=true`; production, personal, or other environments should not enable it.

## Tests and distribution

Run `pnpm test` and `pnpm test:e2e`. For local installation, `pnpm pack:stdio` packages the current host binary. Use `pnpm docker:build:mcp-http` to build the HTTP image. See [Deployment](docs/DEPLOYMENT.md) for details.

[GitHub Actions](docs/DEPLOYMENT.md#5-github-actions-自动发布) uploads native archives for five platforms and their checksums to GitHub Releases and pushes a multi-architecture HTTP image to GHCR. A manual run tests the artifacts without publishing them.

## Documentation

- [docs/INDEX.md](docs/INDEX.md): Documentation index and reading order
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md): Requirement boundaries and acceptance criteria based on `api.php/v1`
- [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md): MCP development conventions, source reading requirements, and verification workflow
- [docs/TOOL_CONTRACT.md](docs/TOOL_CONTRACT.md): Current MCP tool contract
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — native executables and HTTP MCP containers
- [docs/ZENTAO_API_V1.md](docs/ZENTAO_API_V1.md): REST v1 API catalog extracted from the ZenTao 22.1 source code
- [apps/zentao-fix-bug/SKILL.md](apps/zentao-fix-bug/SKILL.md): Optional Codex skill; the MCP also embeds the workflow guide from the same source

[Rust migration and validation](task/P14_RUST_BACKEND_PLAN.md)

## REST v1 Catalog Generation

`data/zentao-api-v1-catalog.json` and `docs/ZENTAO_API_V1.md` are both generated by script. The data source is the ZenTao source code:

- Route table: `config/apiv1.php`
- Entry implementations: `api/v1/entries/*.php`
- Source root: supplied as a command argument or through `ZENTAO_SOURCE_ROOT` when running the generator; it is not stored in the repository.

The generated result contains routes, methods, entries, fields, required fields, path params, and the `summary`, `pathParamDetails`, `queryParamDetails`, `bodyFieldDetails`, `controllerCalls`, `modelCalls`, `responseShape`, `writeEffect`, and `usageHints` inferred from the source code. This information is used by `zentao_search_api`, `zentao_call_api`, Debug HTTP, and REST Explorer to help AI determine API usage, parameter sources, and response structures.

Do not manually edit the generated JSON or `docs/ZENTAO_API_V1.md`. To supplement API descriptions, update `scripts/extract-zentao-api-v1.mjs` first, then regenerate as shown below.

The generator has no built-in local source path. Provide it either as a command argument or through `ZENTAO_SOURCE_ROOT`; the command argument takes precedence.

Pass the source directory directly for a one-off run:

```bash
node scripts/extract-zentao-api-v1.mjs "/absolute/path/to/zentaopms"
```

Set an environment variable for repeated runs:

```bash
export ZENTAO_SOURCE_ROOT="/absolute/path/to/zentaopms"
node scripts/extract-zentao-api-v1.mjs
```

The absolute path is used only to read the source tree and is never written to the catalog or generated documentation. To avoid exposing local directories, generated `sourceRoot` values use the redacted marker `<zentao-source-root>`; maintainer-specific paths belong only in the ignored `.codex/project-conventions.md` file.
