FROM rust:1.95-bookworm AS server
WORKDIR /repo
COPY Cargo.toml Cargo.lock ./
COPY apps/server apps/server
COPY data data
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/repo/target \
    cargo build --locked --release -j 4 && cp target/release/zentao-bugfix-mcp /server

FROM node:20-slim AS admin
WORKDIR /repo
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/admin-web apps/admin-web
RUN pnpm --filter @zentao-bugfix/admin-web install --frozen-lockfile
RUN ADMIN_WEB_BASE=/ pnpm build:admin-web

FROM debian:bookworm-slim
ENV ZENTAO_MCP_HTTP_HOST="0.0.0.0" \
    ZENTAO_MCP_HTTP_PORT="4333" \
    ZENTAO_DATA_DIR="/data" \
    ZENTAO_ADMIN_WEB_DIR="/app/admin-web"
WORKDIR /app
RUN useradd --system --uid 10001 --user-group --create-home zentao-mcp \
    && mkdir -p /data && chown 10001:10001 /data
COPY --from=server /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=server /server /usr/local/bin/zentao-bugfix-mcp
COPY --from=admin /repo/apps/admin-web/dist ./admin-web
USER 10001:10001
VOLUME ["/data"]
EXPOSE 4333
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["bash", "-ec", "exec 3<>/dev/tcp/127.0.0.1/$ZENTAO_MCP_HTTP_PORT; printf 'GET /healthz HTTP/1.1\\r\\nHost: localhost\\r\\nConnection: close\\r\\n\\r\\n' >&3; read -r protocol status rest <&3; test \"$status\" = 200"]
CMD ["zentao-bugfix-mcp", "http"]
