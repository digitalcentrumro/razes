# Răzeș pe Railway

1. Creați un proiect nou pe [Railway](https://railway.com) din repository-ul vostru (fork al Răzeș) sau din imaginea Docker.
2. Adăugați un serviciu **PostgreSQL**.
3. Pe serviciul Răzeș, setați variabilele din [`.env.railway.example`](../../.env.railway.example): `DATABASE_URL`, `BETTER_AUTH_URL` (adresa publică, cu https), `BETTER_AUTH_SECRET`, `RAZES_BACKUP=off`.
4. **Settings → Networking → Generate Domain** (sau domeniul vostru).
5. Deschideți adresa și urmați configurarea.

`railway.json` construiește `Dockerfile` și verifică `/api/health`. Pentru copii de siguranță, porniți **Backups** pe serviciul PostgreSQL (planul Pro).
