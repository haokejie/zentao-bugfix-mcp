FROM node:20-slim AS deps

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

WORKDIR /repo

RUN corepack enable && corepack prepare pnpm@10.33.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps ./apps
COPY packages ./packages

RUN pnpm install --frozen-lockfile

FROM deps AS build

RUN pnpm build:mcp-http
RUN ADMIN_WEB_BASE=/ pnpm build:admin-web

FROM node:20-slim AS runtime

ENV NODE_ENV="production"
ENV ZENTAO_MCP_HTTP_HOST="0.0.0.0"
ENV ZENTAO_MCP_HTTP_PORT="4333"
ENV ZENTAO_DATA_DIR="/data"
ENV ZENTAO_ADMIN_WEB_DIR="/app/admin-web"

WORKDIR /app

RUN useradd --system --uid 10001 --create-home --home-dir /home/zentao-mcp zentao-mcp \
  && mkdir -p /data \
  && chown -R zentao-mcp:zentao-mcp /data /app

COPY --from=build --chown=zentao-mcp:zentao-mcp /repo/apps/mcp-http/dist ./dist
COPY --from=build --chown=zentao-mcp:zentao-mcp /repo/apps/mcp-http/package.json ./package.json
COPY --from=build --chown=zentao-mcp:zentao-mcp /repo/apps/admin-web/dist ./admin-web

USER zentao-mcp

VOLUME ["/data"]
EXPOSE 4333

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4333/healthz').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/main.js"]
