FROM oven/bun:1.4.4 AS base
WORKDIR /app

# Use the local Zscaler CA when present; CI can build without it.
RUN --mount=type=bind,source=.,target=/tmp/build-context \
    if [ -f /tmp/build-context/cert/Zscaler_RootCA.pem ]; then \
        install -m 0644 /tmp/build-context/cert/Zscaler_RootCA.pem \
            /usr/local/share/ca-certificates/zscaler-root-ca.crt && \
        update-ca-certificates; \
    fi
ENV NODE_USE_SYSTEM_CA=1
EXPOSE 3000

FROM base AS dev
ENV NODE_ENV=development
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY src ./src
COPY tsconfig.json ./
CMD ["bun", "--watch", "src/server.ts"]

FROM base AS deps
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM base AS prod
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json tsconfig.json ./
# Run TypeScript directly so the schema scanner can discover source modules.
COPY src ./src
USER bun
CMD ["bun", "src/server.ts"]
