# HTTP MCP 容器

本目录只负责 `HTTP MCP + Admin Web` 容器发布方式。完整说明见 [docs/DEPLOYMENT.md](../../docs/DEPLOYMENT.md)。以下命令均从仓库根目录执行。

项目通过两个渠道发布。

| 渠道 | 发布物 | 说明 |
| --- | --- | --- |
| [GitHub Releases](https://github.com/haokejie/zentao-bugfix-mcp/releases) | 五个平台的原生程序和校验文件 | 本地 AI 客户端通过 stdio 启动 `zentao-bugfix-mcp` |
| GHCR | `ghcr.io/haokejie/zentao-mcp-http` | 在线 MCP endpoint `/mcp` 和后台页面 `/` |

Debug API 和 Debug Web 只用于本地开发，不打进当前容器镜像。

构建本地镜像：

```bash
pnpm docker:build:mcp-http
```

构建并导出 x86/amd64 镜像 tar：

```bash
pnpm docker:pack:mcp-http:x86
```

脚本从根目录 `package.json` 读取版本号，默认输出格式为 `dist-docker/zentao-mcp-http-{version}-amd64.tar`。查看脚本输出可获得本次实际文件名。

在目标机器加载导出的当前版本镜像：

```bash
IMAGE_VERSION="$(node -p "require('./package.json').version")"
docker load -i "dist-docker/zentao-mcp-http-${IMAGE_VERSION}-amd64.tar"
```

构建 x86/amd64 镜像并直接加载到本机 Docker：

```bash
pnpm docker:load:mcp-http:x86
```

运行本地镜像：

```bash
docker run --rm \
  -p 4333:4333 \
  -e ZENTAO_MCP_HTTP_AUTH_TOKEN=local-dev-token \
  -e ZENTAO_MCP_ALLOWED_ORIGINS='*' \
  -e ZENTAO_ADMIN_PASSWORD=change-me-admin-password \
  -v zentao-mcp-data:/data \
  zentao-mcp-http:local
```

访问地址：

- MCP endpoint: `http://127.0.0.1:4333/mcp`
- Admin web: `http://127.0.0.1:4333/`
- Health: `http://127.0.0.1:4333/healthz`

镜像不包含 Debug API 或 Debug Web。运行时配置和请求日志保存在 `/data`。

运行时数据：

| 路径 | 内容 |
| --- | --- |
| `/data/config/runtime-config.json` | Admin Web 保存的运行时配置 |
| `/data/logs/request-YYYY-MM-DD.jsonl` | 请求日志 |

部署注意事项：

- 监听 `0.0.0.0` 时，将 `ZENTAO_MCP_ALLOWED_ORIGINS` 设置为浏览器实际访问后台的 Origin，例如 `http://zentao.example.com:4333`。只有受控内网本地测试才使用 `*`；否则浏览器访问后台 API 会返回 `403 HTTP_ORIGIN_FORBIDDEN`。
- 使用宿主机目录挂载 `/data` 时，确保容器 UID `10001` 可写，例如 `chown -R 10001:10001 /data/zentao-mcp-http/data`。
- 修改 Compose 使用的 `.env` 后，执行 `docker compose up -d --force-recreate`；`docker compose restart` 不会重新加载环境变量。

HTTP MCP 文件下载返回短期 `downloadUrl`。容器通过 `GET /files/download?token=...` 流式转发禅道文件，默认不持久化附件。token 只能使用一次，默认 600 秒过期，可通过 `ZENTAO_MCP_FILE_DOWNLOAD_TOKEN_TTL_SECONDS` 调整。
