# 发布与部署

## 1. 发布形态

当前项目有两种正式打包和发布方式：

| 方式 | 发布物 | 适用场景 | 入口 |
| --- | --- | --- | --- |
| npm 包 | stdio MCP | 本地 AI 客户端，例如 Codex、Cursor、Claude Code 启动子进程调用 | `zentao-bugfix-mcp` |
| Docker 镜像 | HTTP MCP + Admin Web | 内网或服务器部署，远程 MCP 客户端通过 Streamable HTTP 调用，同时提供后台配置和请求日志页面 | `/mcp`、`/`、`/api/*` |

调试用的 `debug-api` 和 `web` 不属于正式发布物，只用于本地开发联调。

## 2. 应用边界

| 发布物 | 目录 | 用途 | 发布方式 |
| --- | --- | --- | --- |
| stdio MCP | `apps/mcp-stdio` | 本地 AI 客户端通过 stdio 调用 MCP tools | npm 包 |
| HTTP MCP | `apps/mcp-http` | 在线或远程 MCP 客户端通过 Streamable HTTP 调用 | Docker 容器 |
| Admin Web | `apps/admin-web` | 在线后台管理禅道配置和请求日志 | 内置到 HTTP MCP 容器根路径 `/` |
| Debug API | `apps/debug-api` | 本地 REST Explorer 和接口调试 | 默认不发布 |
| Debug Web | `apps/web` | 本地调试控制台 | 默认不发布 |
| ZenTao Fix Bug Skill | `apps/zentao-fix-bug` | Codex skill 和 MCP workflow guide 源文件 | 可选安装；指南数据随 core 打包 |

共享逻辑位于：

- `packages/zentao-core`：禅道配置、REST v1 catalog、workflow guide 数据、HTTP client、service、请求日志和错误封装。
- `packages/mcp-tools`：MCP server factory、tool schema 和 tool 注册。

## 3. 方式一：stdio MCP npm 包

### 3.1 产物说明

`stdio MCP` 发布为 npm 包，包名当前为：

```text
zentao-bugfix-mcp
```

CLI 命令为：

```text
zentao-bugfix-mcp
```

这个方式只负责 MCP JSON-RPC over stdio，不监听 HTTP 端口，不包含后台页面，也不包含 Debug API。

发布文件由 `apps/mcp-stdio/package.json` 的 `files` 白名单控制，只包含：

| 内容 | 说明 |
| --- | --- |
| `bin` | CLI 启动脚本 |
| `dist` | tsup 构建后的 stdio MCP 代码 |
| `.env.example` | 环境变量示例 |
| `README.md` / `README.en.md` | npm 包说明 |

`dist` 中已内联共享包逻辑；`zentao_get_workflow_guide` 使用的指南数据来自 `packages/zentao-core/data/workflow-guides.json`，修改 skill 后需先运行 `pnpm build:skill`。

### 3.2 本地构建和启动

从仓库根目录执行：

```bash
pnpm install
pnpm build:stdio
pnpm start:stdio
```

也可以直接运行 CLI bin：

```bash
node apps/mcp-stdio/bin/zentao-bugfix-mcp.js
```

### 3.3 npm 打包检查

打 tarball：

```bash
pnpm pack:stdio
```

`apps/mcp-stdio/package.json` 已配置：

- `prepack`：打包前自动执行 `pnpm build && pnpm smoke`。
- `prepublishOnly`：发布前自动执行 `pnpm build && pnpm smoke`。

因此 `pnpm pack:stdio` 会同时验证构建和 MCP tools/list smoke。

### 3.4 发布命令

内部 npm 仓库或公网 npm 发布时，在确认包名、registry 和权限后执行：

```bash
npm publish ./release/zentao-bugfix-mcp-0.1.4.tgz
```

也可以直接发布 workspace 包目录，发布前会触发 `prepublishOnly`：

```bash
pnpm --filter zentao-bugfix-mcp publish
```

发布前必须确认 tarball 内不包含 `.env`、运行日志、后台页面、Docker 文件、测试账号或附件。

### 3.5 AI 客户端配置示例

本地源码方式：

```json
{
  "mcpServers": {
    "zentao-bugfix": {
      "command": "node",
      "args": [
        "/Users/zoujunkun/study/zentao-bugfix-mcp/apps/mcp-stdio/bin/zentao-bugfix-mcp.js"
      ],
      "env": {
        "ZENTAO_BASE_URL": "http://<zentao-host>",
        "ZENTAO_ACCOUNT": "<zentao-account>",
        "ZENTAO_PASSWORD": "<zentao-password>"
      }
    }
  }
}
```

npm 全局安装后直接调用 bin：

```json
{
  "mcpServers": {
    "zentao-bugfix": {
      "command": "zentao-bugfix-mcp",
      "env": {
        "ZENTAO_BASE_URL": "http://<zentao-host>",
        "ZENTAO_ACCOUNT": "<zentao-account>",
        "ZENTAO_PASSWORD": "<zentao-password>"
      }
    }
  }
}
```

部分客户端（如 ccs）需要显式声明 `type: "stdio"`，并通过 `npx` 启动：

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
        "ZENTAO_PASSWORD": "<zentao-password>"
      }
    }
  }
}
```

stdio 入口只输出 MCP JSON-RPC 到 `stdout`，普通日志必须写入 `stderr`，否则会污染 MCP 协议。

## 4. 方式二：HTTP MCP Docker 镜像

### 4.1 产物说明

`HTTP MCP` 发布为 Docker 镜像，当前本地镜像名为：

```text
zentao-mcp-http:local
```

镜像包含：

| 内容 | 说明 |
| --- | --- |
| `apps/mcp-http` | Streamable HTTP MCP 服务、后台 API、健康检查 |
| `apps/admin-web/dist` | 后台管理页面，挂载到根路径 `/` |
| `packages/zentao-core` | 禅道 REST v1 client、配置、日志和 catalog |
| `packages/mcp-tools` | 共享 MCP tools |

镜像不包含：

- `apps/debug-api`
- `apps/web`
- `task/`
- 真实 `.env`
- 请求日志
- `/data` 运行数据

### 4.2 本地构建与 x86 打包

本地直接构建当前机器架构镜像：

```bash
pnpm docker:build:mcp-http
```

Dockerfile 会构建后台页面，等价于在镜像构建阶段执行：

```bash
ADMIN_WEB_BASE=/ pnpm build:admin-web
pnpm build:mcp-http
```

常用发布打包使用 x86/amd64 架构，并导出 Docker image tar：

```bash
pnpm docker:pack:mcp-http:x86
```

默认等价于：

```bash
docker buildx build \
  --platform linux/amd64 \
  -f deploy/mcp-http/Dockerfile \
  -t zentao-mcp-http:0.1.4-amd64 \
  --output type=docker,dest=dist-docker/zentao-mcp-http-0.1.4-amd64.tar \
  .
```

在目标机器导入：

```bash
docker load -i dist-docker/zentao-mcp-http-0.1.4-amd64.tar
```

如果只想构建 x86/amd64 并加载到本地 Docker，不导出 tar：

```bash
pnpm docker:load:mcp-http:x86
```

可选参数：

| 用法 | 说明 |
| --- | --- |
| `pnpm docker:pack:mcp-http:x86` | 常用打包命令，构建 `linux/amd64` 并导出 tar |
| `pnpm docker:load:mcp-http:x86` | 构建 `linux/amd64` 并加载到本地 Docker，不导出 tar |
| `pnpm docker:buildx:mcp-http` | buildx 原始别名，默认同样导出 x86/amd64 tar |
| `pnpm docker:buildx:mcp-http -- load` | 构建 `linux/amd64` 并加载到本地 Docker，不导出 tar |
| `IMAGE_VERSION=1.0.0 pnpm docker:buildx:mcp-http` | 指定版本号，默认生成 tag `1.0.0-amd64` |
| `IMAGE_TAG=1.0.0-amd64 pnpm docker:buildx:mcp-http` | 显式指定完整镜像 tag |
| `OUTPUT_FILE=dist-docker/mcp-http.tar pnpm docker:buildx:mcp-http` | 指定导出 tar 路径 |
| `IMAGE_NAME=registry.example.com/zentao/mcp-http IMAGE_TAG=1.0.0 pnpm docker:buildx:mcp-http -- push` | 构建并推送到镜像仓库 |

### 4.3 本地运行

```bash
docker run --rm \
  -p 4333:4333 \
  -e ZENTAO_MCP_HTTP_AUTH_TOKEN=local-dev-token \
  -e ZENTAO_MCP_ALLOWED_ORIGINS='*' \
  -e ZENTAO_ADMIN_PASSWORD=change-me-admin-password \
  -e ZENTAO_BASE_URL=http://zentao.example.internal \
  -e ZENTAO_ACCOUNT=change-me-zentao-account \
  -e ZENTAO_PASSWORD=change-me-zentao-password \
  -v zentao-mcp-data:/data \
  zentao-mcp-http:local
```

启动后访问：

| Path | 说明 |
| --- | --- |
| `GET /healthz` | 健康检查 |
| `POST /mcp` | MCP Streamable HTTP endpoint |
| `GET /` | 后台管理页面，当前项目不使用 `/admin` |
| `/api/*` | 后台配置和请求日志 API |

### 4.4 Docker Compose

示例文件：

```bash
deploy/mcp-http/docker-compose.example.yml
```

启动：

```bash
docker compose -f deploy/mcp-http/docker-compose.example.yml up
```

### 4.5 必要环境变量

生产或共享环境建议至少设置：

| 变量 | 说明 |
| --- | --- |
| `ZENTAO_MCP_HTTP_HOST` | 容器内监听地址，容器部署通常为 `0.0.0.0` |
| `ZENTAO_MCP_HTTP_PORT` | 容器内监听端口，默认 `4333` |
| `ZENTAO_MCP_HTTP_AUTH_TOKEN` | `/mcp` Bearer token，非 localhost 部署必须配置 |
| `ZENTAO_MCP_ALLOWED_ORIGINS` | 浏览器可访问的后台 Origin allowlist，例如 `http://<zentao-host>:4333`；内网可信环境可设为 `*` |
| `ZENTAO_ADMIN_PASSWORD` 或 `ZENTAO_ADMIN_TOKEN` | 后台登录凭据，非 localhost 部署必须配置 |
| `ZENTAO_DATA_DIR` | 运行数据目录，容器中推荐 `/data` |
| `ZENTAO_CONFIG_SECRET` | 加密保存后台配置中的 `password` 和 `token` |
| `ZENTAO_MCP_FILE_DOWNLOAD_TOKEN_TTL_SECONDS` | HTTP MCP 附件下载短期 URL 有效期，默认 `600` 秒 |

禅道连接信息有两种配置方式：

| 方式 | 说明 |
| --- | --- |
| 环境变量 | 固定部署时使用，例如 `ZENTAO_BASE_URL`、`ZENTAO_ACCOUNT`、`ZENTAO_PASSWORD` |
| 后台配置 | 运行后在后台页面保存，写入 `/data/config/runtime-config.json` |

环境变量优先级高于后台保存配置。如果希望后台配置完全生效，不要在容器环境变量里固定 `ZENTAO_BASE_URL`、`ZENTAO_ACCOUNT`、`ZENTAO_PASSWORD`。

默认不允许真实写入 REST `POST`、`PUT`、`DELETE`。需要测试写入时显式设置：

```bash
ZENTAO_ALLOW_ALL_REST_WRITE=true
```

`dryRun=true` 永远不发送真实写请求。

### 4.6 数据持久化

容器运行数据放在 `ZENTAO_DATA_DIR`，推荐挂载 Docker volume：

```bash
docker volume create zentao-mcp-data
```

容器内主要文件：

| 路径 | 内容 |
| --- | --- |
| `/data/config/runtime-config.json` | 后台保存的运行时配置 |
| `/data/logs/request-YYYY-MM-DD.jsonl` | 请求日志，一行一条 JSON |

如果没有挂载 `/data`，容器删除后后台配置和请求日志会丢失。

如果 `/data` 使用宿主机 bind mount，需要保证容器用户 `10001` 可写：

```bash
chown -R 10001:10001 /data/zentao-mcp-http/data
```

修改 Compose `.env` 后必须重新创建容器，才能让环境变量生效：

```bash
cd /data/zentao-mcp-http
docker compose up -d --force-recreate
```

仅执行 `docker compose restart` 不会重新加载 `.env`，可能导致 `ZENTAO_MCP_ALLOWED_ORIGINS` 等新配置不生效。

`ZENTAO_MCP_ALLOWED_ORIGINS=*` 会允许任意浏览器 Origin 访问后台 API 和 MCP HTTP endpoint 的跨域响应，但仍需要后台登录凭据和 `/mcp` Bearer token。这个配置适合当前内网测试环境或 IP 经常变化的部署；公网部署建议配置明确域名或反向代理地址。

HTTP MCP 的附件下载默认不写入 `/data` 或容器临时目录。`zentao_download_file` 会返回一个短期 `downloadUrl`，客户端请求 `GET /files/download?token=...` 时，HTTP MCP 服务实时从禅道拉取附件并 stream 给客户端。这个 token 一次性使用，默认 10 分钟过期。

### 4.7 本次工具测试服务器部署记录

2026-05-20 在 `工具测试服务器 <zentao-host>` 部署 `zentao-mcp-http:0.1.0-amd64` 时记录以下问题和处理方式：

| 问题 | 现象 | 处理 |
| --- | --- | --- |
| `/mcp` 响应后重复写错误响应 | MCP smoke 后容器日志出现 `ERR_HTTP_HEADERS_SENT` 并重启 | HTTP MCP 已重构为 Fastify 分层实现，`routes/mcp.ts` 通过 `reply.hijack()` 接管 MCP 响应，并在 `http/response.ts` 统一处理 `headersSent/writableEnded` |
| bind mount 数据目录不可写 | 容器日志出现 `EACCES: permission denied, mkdir '/data/logs'` | 将宿主机数据目录属主改为 `10001:10001` |
| 后台 API Origin 被拒绝 | 浏览器打开后台后 `/api/session` 返回 `403 HTTP_ORIGIN_FORBIDDEN` | 配置明确 Origin，或内网测试环境使用 `ZENTAO_MCP_ALLOWED_ORIGINS=*`，然后 `docker compose up -d --force-recreate` |
| Compose 环境变量未更新 | 修改 `.env` 后 `docker compose restart` 仍然 403 | 使用 `docker compose up -d --force-recreate` 重建容器 |

## 5. 两种方式的发布检查

发布前至少执行：

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm test:mcp-smoke
pnpm test:mcp-http-smoke
pnpm pack:stdio
pnpm build:admin-web
pnpm docker:build:mcp-http
```

stdio npm smoke：

```bash
pnpm test:mcp-smoke
pnpm pack:stdio
```

HTTP Docker smoke：

```bash
docker run --rm -d \
  --name zentao-mcp-http-smoke \
  -p 4333:4333 \
  -e ZENTAO_MCP_HTTP_AUTH_TOKEN=local-dev-token \
  -e ZENTAO_ADMIN_PASSWORD=change-me-admin-password \
  -v zentao-mcp-data:/data \
  zentao-mcp-http:local

curl http://127.0.0.1:4333/healthz
ZENTAO_MCP_HTTP_AUTH_TOKEN=local-dev-token pnpm smoke:mcp-http
docker rm -f zentao-mcp-http-smoke
```

## 6. 发布边界

- 不修改禅道源码。
- 不把 `.env`、测试账号密码、请求日志、`ZENTAO_DATA_DIR` 内容打入 npm 包或 Docker 镜像。
- 不把 Debug API 暴露到正式 HTTP MCP 容器。
- 不把 Debug Web 暴露到正式 HTTP MCP 容器。
- 不在后台前端本地存储禅道密码或 token；密码和 token 只通过后台 API 保存到服务端配置文件。
- stdio npm 包和 HTTP Docker 镜像共享 `packages/zentao-core`、`packages/mcp-tools`，不得各自复制一套 tool 或 REST 调用逻辑。
