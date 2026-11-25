# syntax=docker/dockerfile:1.7
# Production image for the Express API (Phase 4A; docs/operations/CONTAINER.md).
#   docker build -t jrp-api .                      # runtime image (default target)
#   docker build -t jrp-api-migrate --target migrate .   # one-off `prisma migrate deploy` job
# No secret is copied into any layer: configuration comes only from the runtime environment. `.dockerignore` keeps
# .env files, databases dumps, datasets and the web app out of the build context.

ARG NODE_VERSION=22
ARG PNPM_VERSION=12.18.0

# ---------------------------------------------------------------- build: install, compile, prune
FROM node:${NODE_VERSION}-bookworm-slim AS build
ARG PNPM_VERSION
# openssl: required by the Prisma query engine; build tools: bcrypt's native module when no prebuilt binary fits.
RUN apt-get update && apt-get install -y --no-install-recommends openssl python3 make g++ \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo

# Manifests first, so dependency installation is cached until a lockfile or package.json changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/planner-engine/package.json packages/planner-engine/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

COPY tsconfig.json ./
COPY packages ./packages
COPY apps/api ./apps/api
COPY prisma ./prisma
RUN pnpm --filter @job-planner/planner-engine build \
    && pnpm prisma generate \
    && pnpm --filter api build

# A self-contained production copy of the API: its production dependencies and the built planning engine only.
RUN pnpm --filter api deploy --prod /out \
    && mkdir -p /out/prisma && cp prisma/schema.prisma /out/prisma/ \
    && node_modules/.bin/prisma generate --schema /out/prisma/schema.prisma

# ---------------------------------------------------------------- migrate: one-off release job (not the server)
# Runs `prisma migrate deploy` against DATABASE_URL and exits. Take a verified backup first (docs/operations/BACKUP_RESTORE.md).
FROM build AS migrate
WORKDIR /repo
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy", "--schema", "prisma/schema.prisma"]

# ---------------------------------------------------------------- runtime: minimal, non-root
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl tini \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production \
    PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./package.json
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /out/dist ./dist
COPY --from=build --chown=node:node /out/prisma ./prisma
USER node
EXPOSE 4000
# Liveness only (no database): the platform restarts a hung process, not one whose database is briefly down.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
# tini forwards SIGTERM to Node, which then shuts down gracefully (src/index.ts).
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "dist/index.js"]
