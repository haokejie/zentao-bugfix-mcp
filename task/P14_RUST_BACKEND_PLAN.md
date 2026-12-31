# P14 · Rust 后端重构与验收

**DONE · 本地实现与验收通过** · `refactor/rust-backend` · 基线 `master@7c111d9`

版本 `0.2.0-alpha.1`。原生程序和 HTTP 镜像已构建。[自动发布](../docs/DEPLOYMENT.md#5-github-actions-自动发布)只使用 GitHub Releases 和 GHCR，npm 压缩包仅供本地安装。

## 实现方式

`apps/server` 是唯一的 Rust 后端包。用 `core`、`mcp`、`http` 三个模块分别处理禅道业务、工具注册和 HTTP 路由。一个程序支持 `stdio`（默认）、`http`、`debug` 三种模式。复用已有 catalog、工作流指南和生成脚本，两个 Vue 前端与 `devflow-skills` 保持不动。

## 三步交付

- [x] **1. 本机可用。** 直接实现共享核心和仓库现有的 11 个工具，交付 macOS arm64 Release 二进制。用现有 MCP 客户端对照工具参数、返回和错误，验证指南、Bug 查询、本地附件及写操作预演。对比 1 个和 10 个连接下直接启动 Node 与 Rust 的内存、启动时间，确认断开后进程退出。此时即可本机试用，无需等待打包发布。
- [x] **2. 完成 HTTP 和调试服务。** HTTP 复用同一份工具注册表，保留 4333 端口的 Streamable HTTP、管理后台、9 个管理接口和一次性下载链接。4321 端口独立提供 7 个调试接口。只模拟禅道上游，让原版前端直连 Rust，验证登录、配置重载、日志、查询和下载。
- [x] **3. 切换并清理。** 保留现有 npm 命令、Docker 镜像入口、环境变量和数据格式。用隔离数据验证新旧配置互读、启动和回退。通过后切换构建脚本，移除 TypeScript 后端及废弃依赖，保留前端、生成器和客户端测试，更新文档。

## 验收结果

- `pnpm typecheck`、`pnpm build:mcp`、`pnpm build:web`、`pnpm build:admin-web`、`cargo fmt --all --check` 和 Clippy 通过。编译使用 Rust 1.95，Clippy 使用本机已安装的 1.99.0 工具链。
- `pnpm test` 通过 1 项 Rust 单测和 45 项客户端与 HTTP 测试。`pnpm test:e2e` 通过 2 项 Chromium 测试，覆盖 REST Explorer、Bug 详情、附件、管理登录、配置重载和请求日志。
- 与 `7c111d9` 的 11 个工具定义逐项一致。27 组离线调用排除版本号、时间戳和生成时间后结果一致。对照使用仓库构建的版本，本机旧 npm 包的 9 个工具不足以覆盖确认和解决 Bug。
- 保留独立写入开关，模拟上游验证预演、拒绝与允许写入次数。用隔离数据验证新旧加密配置和 JSONL 请求日志双向可读。未向真实禅道写入，P12、P13 的真实联调仍独立记录。
- macOS arm64 原生程序和 stdio npm 入口通过工具发现与指南读取。Linux x64 在 Debian 容器验证 npm 离线安装、握手与发现全部 11 个工具。linux/amd64 镜像验证非 root 运行、健康检查、管理登录、HTTP MCP 和重启后配置保留。后续 GitHub Actions 预演通过 Windows x64、macOS x64、Linux x64 和 arm64 构建。macOS arm64 使用本机产物验证。

### 资源对照

macOS 同机直接启动 Node 与 Rust Release，均不经过 npx。分别保持 1 个、10 个 stdio 连接，完成初始化和工具发现后空闲 5 秒取 `top MEM` 合计。交替顺序测 3 轮，表中为各轮中位数。每轮关闭输入后全部进程在 5 秒内退出。

| 连接数 | Node | Rust | 降幅 |
| --- | ---: | ---: | ---: |
| 1 | 51 MiB | 2.56 MiB | 95.0% |
| 10 | 512 MiB | 25.39 MiB | 95.0% |

单进程从启动到列出工具的中位数约为 99 ms 和 5.9 ms。采样期间有构建负载，耗时只用于本机对照。进程统计不等于系统实际释放量，以上数据不代表大文件下载峰值或在线服务用量。
