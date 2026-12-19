# Răzeș cu Docker

## Varianta simplă: un container, baza de date inclusă

```bash
docker build -t razes .
docker run -d --name razes -p 3000:3000 -v razes-data:/data --restart unless-stopped razes
```

Deschideți `http://<server>:3000` și urmați configurarea. Totul (baza de date PGlite, cheia de sesiune, copiile zilnice) stă în volumul `razes-data`.

## Varianta pentru server: cu PostgreSQL

```bash
cp .env.docker.example .env      # completați POSTGRES_PASSWORD
docker compose up -d
```

`docker-compose.yml` pornește Răzeș și PostgreSQL 17, cu volume pentru date, bază și copii de siguranță (`razes-backups`).

## https și adresa publică

Răzeș nu face singur https. Puneți-l în spatele unui proxy (Caddy, Nginx, Traefik sau Cloudflare Tunnel) și setați în `.env`:

```env
BETTER_AUTH_URL=https://razes.obstea-mea.ro
```

Exemplu Caddy (certificat automat):

```
razes.obstea-mea.ro {
  reverse_proxy localhost:3000
}
```

## Actualizare

```bash
git pull
docker compose up -d --build
```

Migrațiile bazei de date rulează automat la pornire.

## Variabile

Toate sunt opționale și descrise în [`.env.example`](../../.env.example).
