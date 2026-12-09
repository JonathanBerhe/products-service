# syntax=docker/dockerfile:1

# Pinned versions. Dependabot (.github/dependabot.yml) proposes updates.
# Keep NODE_VERSION and .nvmrc equal to the Node version of the runtime image below.
ARG NODE_VERSION=26.14.0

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

# ---- 3. Runtime: Chainguard Node on Wolfi, non-root, no package manager ------------------
# Chainguard rebuilds this Wolfi image every day, so security fixes arrive sooner than in
# distroless. The free plan has only the `latest` tag, so the digest pins the image.
FROM cgr.dev/chainguard/node:latest@sha256:a844298f9f9316f201bfd54c8d376eb3d70d8859de100c7104dd852153c6e20d AS runtime

ARG APP_VERSION=1.0.0
LABEL org.opencontainers.image.title="products-service" \
      org.opencontainers.image.description="Products microservice (NestJS, Sequelize, MySQL)" \
      org.opencontainers.image.version="${APP_VERSION}"

ENV NODE_ENV=production \
    APP_VERSION=${APP_VERSION} \
    PORT=3000 \
    LOG_FORMAT=json

WORKDIR /app
# The files stay owned by root and read-only for UID 65532, the user that runs the process.
# A compromised process cannot change the application code.
COPY --from=build /app/build ./

USER 65532:65532
EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 \
  CMD ["/usr/bin/node", "dist/healthcheck.js"]

ENTRYPOINT ["/usr/bin/node", "--enable-source-maps"]
# The OpenTelemetry bootstrap loads before the app. It does nothing when OTEL_SDK_DISABLED=true.
CMD ["--import", "./dist/instrumentation.js", "dist/main.js"]
