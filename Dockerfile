# syntax=docker/dockerfile:1

# Pinned versions. Dependabot (.github/dependabot.yml) proposes updates.
ARG NODE_VERSION=24.23.0

# ---- 1. All dependencies, for the build ---------------------------------------------------
FROM node:${NODE_VERSION}-trixie-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: no install script of a dependency runs in the build (supply chain risk).
RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts --no-audit --no-fund

# ---- 2. Compile, then keep only what runs -------------------------------------------------
# scripts/build-standalone.ts copies into build/ only the dependency files that dist/ loads.
FROM deps AS build
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
COPY scripts/build-standalone.ts ./scripts/build-standalone.ts
RUN npm run build:standalone

# ---- 3. Runtime: distroless, non-root, no shell, no package manager -----------------------
FROM gcr.io/distroless/nodejs24-debian13:nonroot AS runtime

ARG APP_VERSION=1.0.0
LABEL org.opencontainers.image.title="products-service" \
      org.opencontainers.image.description="Products microservice (NestJS, Sequelize, MySQL)" \
      org.opencontainers.image.version="${APP_VERSION}"

ENV NODE_ENV=production \
    APP_VERSION=${APP_VERSION} \
    PORT=3000 \
    LOG_FORMAT=json

WORKDIR /app
# The files stay owned by root and read-only for the "nonroot" user that runs the process.
# A compromised process cannot change the application code.
COPY --from=build /app/build ./

USER nonroot
EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 \
  CMD ["/nodejs/bin/node", "dist/healthcheck.js"]

ENTRYPOINT ["/nodejs/bin/node", "--enable-source-maps"]
# The OpenTelemetry bootstrap loads before the app. It does nothing when OTEL_SDK_DISABLED=true.
CMD ["--import", "./dist/instrumentation.js", "dist/main.js"]
