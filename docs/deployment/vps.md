# Răzeș pe un server propriu (VPS, server în birou)

Cel mai simplu: [Docker](docker.md). Fără Docker:

```bash
# Node 24 și pnpm
git clone https://github.com/digitalcentrumro/razes.git && cd razes
pnpm install --frozen-lockfile
pnpm build && pnpm package            # → dist/razes
cd dist/razes
PORT=3000 HOSTNAME=127.0.0.1 RAZES_DATA_DIR=/var/lib/razes NODE_ENV=production node server.js
```

Exemplu de serviciu systemd (`/etc/systemd/system/razes.service`):

```ini
[Unit]
Description=Răzeș
After=network.target

[Service]
WorkingDirectory=/opt/razes
ExecStart=/usr/bin/node server.js
Environment=NODE_ENV=production PORT=3000 HOSTNAME=127.0.0.1 RAZES_DATA_DIR=/var/lib/razes
Environment=BETTER_AUTH_URL=https://razes.obstea-mea.ro
User=razes
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

În față, un proxy cu https (Caddy: `reverse_proxy localhost:3000`). Pentru PostgreSQL în loc de baza inclusă, setați `DATABASE_URL`.
