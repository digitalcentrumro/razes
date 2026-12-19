# Răzeș as a container: the self-contained server from `pnpm build` + scripts/package.mjs, data in the /data volume.
#
#   docker build -t razes .
#   docker run -d -p 3000:3000 -v razes-data:/data --name razes razes
#
# Without DATABASE_URL it uses the built-in database (PGlite) in /data; with docker-compose.yml, PostgreSQL.

FROM node:24-bookworm-slim AS build
WORKDIR /src
RUN corepack enable
COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build && node scripts/package.mjs /app

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    RAZES_DATA_DIR=/data \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app /app
RUN mkdir -p /data && chown node:node /data
USER node
# No VOLUME instruction: Railway refuses it. Mount /data with -v (docker run) or the compose volume.
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
