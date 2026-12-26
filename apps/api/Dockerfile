# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@12.31.0 --activate

# Stage 1: Prune monorepo to @gradagora/api dependency graph
FROM base AS pruner
WORKDIR /app
COPY . .
RUN npx --yes turbo@2.11.17 prune @gradagora/api --docker

# Stage 2: Install deps and build @gradagora/contracts + @gradagora/api
FROM base AS builder
WORKDIR /app
COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY pnpm-workspace.yaml ./pnpm-workspace.yaml
RUN pnpm install --frozen-lockfile

COPY --from=pruner /app/out/full/ ./
COPY tsconfig.base.json ./tsconfig.base.json
RUN pnpm --filter @gradagora/contracts build && pnpm --filter @gradagora/api build
RUN mkdir -p apps/api/dist/db/migrations && cp -r apps/api/db/migrations/. apps/api/dist/db/migrations/

# Stage 3: Minimal production runtime (non-root)
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

COPY --from=pruner /app/out/json/ ./
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY pnpm-workspace.yaml ./pnpm-workspace.yaml
RUN pnpm install --prod --frozen-lockfile && pnpm store prune || true

COPY --from=builder /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=builder /app/apps/api/dist ./apps/api/dist

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 --ingroup nodejs gradagora \
  && chown -R gradagora:nodejs /app

USER gradagora
EXPOSE 8080
CMD ["node", "apps/api/dist/src/main.js"]
