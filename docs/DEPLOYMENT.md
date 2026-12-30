# 发布与部署

自动发布、首次授权和失败恢复见[第 5 节](#5-github-actions-自动发布)。

## 1. 选择入口

同一 Rust 服务实现本地 stdio 和在线 HTTP。个人开发机优先直接使用二进制。已有 npm 工作流可安装携带目标平台文件的包。服务器使用 Docker 镜像，管理页面随镜像部署。本地调试模式 `debug` 独立启动，不在在线服务中注册。

## 2. 原生 stdio

Rust 1.95+ 可以直接从仓库构建，已内置接口目录和指南。

```bash
cargo build --locked --release
./target/release/zentao-bugfix-mcp --version
```

本机开发可用上面的 Cargo 命令。分发原生文件时请用 `pnpm build:server`，它会重映射 Rust 编译时的本机路径。

将可执行文件放到稳定的本地路径，在宿主中保留原连接名称、环境变量和凭据，把 `command` 换成绝对路径，清空旧 npx 参数。程序默认使用 stdio。每个 MCP 连接启动一个进程，标准输出只写 JSON-RPC。示例见 [README](../README.md)。

使用受信任的禅道站点根地址，子目录需包含在 `ZENTAO_BASE_URL`。配置 Token 或账号密码。只在本机设置真实值。先验证工具发现与 `zentao_get_workflow_guide`，再验证需要凭据的只读工具。

## 3. npm 分发

包名和命令均为 `zentao-bugfix-mcp`。打包需要 pnpm 10.33.0、Node.js 及 Rust 工具链。在仓库根目录执行。

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm pack:stdio
```

默认产物 `release/zentao-bugfix-mcp-<版本>.tgz` 只包含本机平台。可以在一次打包中追加经过验证的同版本目标文件。例如，在 macOS arm64 主机同时加入 Linux x64 版本。

```bash
pnpm pack:stdio -- linux-x64=/path/to/linux/zentao-bugfix-mcp
```

- 在所有目标平台核对版本、架构、执行权限和动态库依赖。Linux x64 的 Debian 构建依赖 glibc，不承诺 Alpine/musl 兼容。Windows 源文件应为相应架构的 .exe。
- `scripts/pack-stdio.mjs` 在临时目录打包启动脚本、文档、示例和 `native/<os>-<arch>/` 中的二进制。安装时不下载或编译。缺少对应平台时明确退出。
- 用 `tar -tf` 核对清单，用 `npm install -g ./release/zentao-bugfix-mcp-<版本>.tgz` 安装已验证的包。宿主可直接执行安装后的同名命令。支持进程替换的 Unix Node 环境会直接运行原生程序，其他环境保留一个 Node 启动器。npx 还会增加自身开销。
- 发布前核对根包、npm 清单、Rust 包、镜像和指南版本。先在目标平台从 tarball 运行 smoke，明确支持范围。需要发布时使用已验收的 tarball，不能从源码目录直接发布或覆盖已发布版本。

## 4. HTTP MCP Docker 镜像

### 4.1 产物说明

`deploy/mcp-http/Dockerfile` 分别构建 Rust 服务与 Vue 管理页面。运行层包含二进制、CA 证书和静态文件，不依赖 Node。默认启用 `http` 模式并以 UID 10001 运行。反向代理时只对可信代理设置 `ZENTAO_MCP_TRUST_PROXY=true`。

### 4.2 本地构建与 x86 打包

本地直接构建当前机器架构镜像：

```bash
pnpm docker:build:mcp-http
```

Dockerfile 会构建后台页面，等价于在镜像构建阶段执行：

```bash
ADMIN_WEB_BASE=/ pnpm build:admin-web
cargo build --release --locked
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
  -t zentao-mcp-http:0.2.0-alpha.1-amd64 \
  --output type=docker,dest=dist-docker/zentao-mcp-http-0.2.0-alpha.1-amd64.tar \
  .
```

在目标机器导入：

```bash
docker load -i dist-docker/zentao-mcp-http-0.2.0-alpha.1-amd64.tar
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
  -p 127.0.0.1:4333:4333 \
  -e ZENTAO_MCP_HTTP_AUTH_TOKEN=local-dev-token \
  -e ZENTAO_MCP_ALLOWED_ORIGINS=http://127.0.0.1:4333 \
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

### 4.7 升级与回退

- 候选版本使用独立端口和数据目录，先验证 `/healthz`、后台登录、`pnpm smoke:mcp-http` 和容器重启。非默认地址用 `ZENTAO_MCP_HTTP_URL` 指向实际 MCP 路径。
- 运行时配置沿用 `enc:v1:` 加密格式，升级时保留相同的 `ZENTAO_CONFIG_SECRET`。缺少原密钥或解密失败时拒绝加载，勿覆盖原配置。旧版明文配置仍可读，配置密钥后重新保存才会加密已有值。
- 日志使用 UTC 日期分片，默认保留 14 天、总计最多 100 MiB，分别由 `ZENTAO_REQUEST_LOG_RETENTION_DAYS` 与 `ZENTAO_REQUEST_LOG_MAX_MB` 控制。请求记录保留工具、路径、耗时、状态等元数据，不保存完整调用参数。
- 切换前备份挂载数据并记录旧包版本及镜像标识。停止旧进程后再接入原卷。出现问题时停止候选服务、恢复原镜像和兼容数据，重新登录并重新取得附件链接。不要让两个版本同时写一个数据目录。回退不会撤销已在禅道执行的操作。

## 5. GitHub Actions 自动发布

[release.yml](../.github/workflows/release.yml) 在上游仓库收到新建的 `v*` 标签时运行。普通分支推送不发布。手动执行只构建、测试和上传本次运行的 artifacts，即使选中了标签也不会写入 npm、GHCR 或 GitHub Releases。

### 首次启用

1. 将工作流、脚本和 Rust 后端一并合入默认分支 `master`。[GitHub 的手动运行入口](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch)要求工作流存在于默认分支。发布标签也必须指向包含该工作流的提交。
2. 在 [npm 包设置](https://www.npmjs.com/package/zentao-bugfix-mcp/access) 的 Trusted Publishing 中选择 GitHub Actions，授权 `npm publish`。按下表准确填写。工作流使用 GitHub OIDC 和 provenance，不需要保存 `NPM_TOKEN`。详见 [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)。
3. 确认仓库允许 GitHub Actions 创建 Release 和写入 [GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)。若已有同名镜像包，检查它对当前仓库的 Actions 写权限。首次发布后按需在 Packages 设置镜像可见性。

| npm 字段 | 值 |
| --- | --- |
| Organization or user | `haokejie` |
| Repository | `zentao-bugfix-mcp` |
| Workflow filename | `release.yml` |
| Environment name | 留空 |

### 预演与发布

先在 Actions 的 **Release ZenTao MCP** 页面选择 **Run workflow**。也可以在默认分支已包含工作流后执行 `gh workflow run release.yml --ref master`。预演会执行本地包安装、工具发现、内置指南读取和 `npm publish --dry-run`。预演通过不能证明发布账号已授权。

发布前让根 `package.json`、`apps/server/Cargo.toml`、`apps/mcp-stdio/package.json` 和 `apps/zentao-fix-bug/package.json` 版本一致。修改版本后运行 `cargo check --workspace` 更新锁文件，再用 `pnpm build:skill` 生成指南。把这些变更和 `Cargo.lock`、`data/workflow-guides.json` 一并纳入发布提交。

只在确定需要对外发布时执行以下命令。先检查当前提交和工作区，标签推送后将自动向三个渠道发布。

```bash
git status -sb
git log -1 --oneline
VERSION=$(node -p "require('./package.json').version")
node scripts/ci/version.mjs "v$VERSION" &&
  git tag -a "v$VERSION" -m "Release v$VERSION" &&
  git push origin "refs/tags/v$VERSION"
```

| 标签示例 | npm 分发标签 | GHCR 镜像标签 | GitHub Release |
| --- | --- | --- | --- |
| `v0.2.0-alpha.1` | `next` | `0.2.0-alpha.1`、`next` | Pre-release |
| `v0.2.0` | `latest` | `0.2.0`、`latest` | 正式发布 |

标签须与源码版本完全相符，支持 SemVer 预发布后缀，不能附加 `+build` 元数据。当前预览版本不能直接打正式版本标签。

### 产物与失败恢复

- 使用五台原生 runner 构建 macOS arm64/x64、Linux arm64/x64 和 Windows x64。每个平台验证二进制和 npm 入口。两个 Linux runner 从测试通过的镜像提取程序，产物面向 glibc。
- 只有测试和全部平台成功才组装 `release-assets`。其中有四个 tar.gz、一个 Windows zip、包含五个平台的 npm tgz 和 `SHA256SUMS`。解压后将可执行文件的绝对路径填入 MCP 客户端。校验下载文件可用 `shasum -a 256 -c SHA256SUMS`。
- 发布按 npm、GHCR、GitHub Release 依次执行。镜像地址为 `ghcr.io/haokejie/zentao-mcp-http`，支持 `linux/amd64` 和 `linux/arm64`。这三个渠道不能原子回滚，已有成功发布不会自动撤销。
- 任一发布步骤失败时，先核对各渠道现状，再在同一次运行中选 **Re-run failed jobs**。中间产物保留 7 天。npm 已有版本只有在完整性和分发标签均一致时才会跳过。若内容不同或版本落后，停止发布并准备新版本，避免移动旧标签。GitHub 若留下未完成草稿，先检查草稿和附件，再决定是否重试。
