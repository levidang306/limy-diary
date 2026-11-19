# Production image for the Limy API. Build from the repository root:
#   docker build -f apps/api/Dockerfile -t limy-api .
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
# `prisma generate` loads prisma.config.ts, which requires DATABASE_URL; it never connects at build time.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build PRISMA_HIDE_UPDATE_MESSAGE=1
COPY . .
RUN pnpm install --frozen-lockfile \
 && pnpm --filter @limy/api... build \
 && pnpm --filter @limy/api deploy --prod --legacy /out \
 && cp -r apps/api/dist apps/api/prisma apps/api/prisma.config.ts apps/api/scripts /out/

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
# Postgres 16 client tools (same major version as the server) for the nightly backup job (docs/RUNBOOKS.md §1).
RUN apk add --no-cache postgresql16-client \
 && addgroup -S limy && adduser -S limy -G limy
COPY --from=build --chown=limy:limy /out /app
USER limy
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:4000/v1/health/live || exit 1
CMD ["node", "dist/main.js"]
