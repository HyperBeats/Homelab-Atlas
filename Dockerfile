# syntax=docker/dockerfile:1

# 1. Stage builder : installe les dépendances (avec build tools pour better-sqlite3 si besoin) et compile Next.js
FROM node:22-bookworm-slim AS builder

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY next.config.mjs tailwind.config.mjs postcss.config.mjs jsconfig.json ./
COPY src ./src

ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build \
  && npm prune --omit=dev

# 2. Stage runner : image finale légère sans outils de compilation, exécutée en utilisateur non-root
FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3001
ENV HOMELAB_DB_PATH=/data/homelab.db

# Répertoire persistant pour la base SQLite homelab.db
RUN mkdir -p /data && chown -R node:node /data /app

COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/next.config.mjs ./next.config.mjs
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/.next ./.next

USER node

EXPOSE 3001

VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3001/api/auth/status').then(r => process.exit(r.status < 500 ? 0 : 1)).catch(() => process.exit(1))"

# Écoute sur 0.0.0.0 dans le conteneur ; restreignez sur 127.0.0.1:3001:3001 côté hôte via docker-compose.yml
CMD ["./node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3001"]
