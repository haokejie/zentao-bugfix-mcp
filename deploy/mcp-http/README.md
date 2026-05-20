# HTTP MCP Container

本目录只负责 `HTTP MCP + Admin Web` 容器发布方式。完整发布说明见：

- `docs/DEPLOYMENT.md`

项目当前有两种正式打包方式：

| 方式 | 发布物 | 说明 |
| --- | --- | --- |
| npm 包 | `apps/mcp-stdio` | 本地 AI 客户端通过 stdio 启动 `zentao-bugfix-mcp` |
| Docker 镜像 | `apps/mcp-http` + `apps/admin-web` | 在线 MCP endpoint `/mcp` 和后台页面 `/` |

Debug API 和 Debug Web 只用于本地开发，不打进当前容器镜像。

Build local image:

```bash
pnpm docker:build:mcp-http
```

Pack and export x86/amd64 image tar:

```bash
pnpm docker:pack:mcp-http:x86
```

Default output:

```text
dist-docker/zentao-mcp-http-0.1.1-amd64.tar
```

Load exported image on the target machine:

```bash
docker load -i dist-docker/zentao-mcp-http-0.1.1-amd64.tar
```

Build and load x86/amd64 image into local Docker:

```bash
pnpm docker:load:mcp-http:x86
```

Run:

```bash
docker run --rm \
  -p 4333:4333 \
  -e ZENTAO_MCP_HTTP_AUTH_TOKEN=local-dev-token \
  -e ZENTAO_MCP_ALLOWED_ORIGINS='*' \
  -e ZENTAO_ADMIN_PASSWORD=change-me-admin-password \
  -v zentao-mcp-data:/data \
  zentao-mcp-http:local
```

Open:

- MCP endpoint: `http://127.0.0.1:4333/mcp`
- Admin web: `http://127.0.0.1:4333/`
- Health: `http://127.0.0.1:4333/healthz`

The image does not include Debug API or Debug Web. Runtime config and request logs are stored under `/data`.

Runtime data:

| Path | Content |
| --- | --- |
| `/data/config/runtime-config.json` | Admin web saved runtime config |
| `/data/logs/request-YYYY-MM-DD.jsonl` | Request logs |

Deployment notes:

- When listening on `0.0.0.0`, set `ZENTAO_MCP_ALLOWED_ORIGINS` to the browser-facing admin origin, for example `http://<zentao-host>:4333`. Use `*` only for trusted internal deployments where any browser Origin may access the admin API after authentication. Otherwise admin API requests from the browser return `403 HTTP_ORIGIN_FORBIDDEN`.
- If `/data` is a host bind mount, make it writable by container UID `10001`, for example `chown -R 10001:10001 /data/zentao-mcp-http/data`.
- After changing `.env` values used by Compose, run `docker compose up -d --force-recreate`; `docker compose restart` does not reload changed environment variables.

HTTP MCP file downloads return a short-lived `downloadUrl`. The container streams the ZenTao file through `GET /files/download?token=...` and does not persist attachments by default. The token is one-time use and expires after 600 seconds by default; adjust it with `ZENTAO_MCP_FILE_DOWNLOAD_TOKEN_TTL_SECONDS`.
