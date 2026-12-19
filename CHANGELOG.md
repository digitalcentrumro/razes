# Changelog

## 1.0.0 — first open-source release

Răzeș becomes free and open source (AGPL-3.0), installed by each commons on its own computer or server.

- Windows installer with a desktop icon; Docker image and docker-compose with PostgreSQL; Railway and Linux guides.
- First-start setup: the installation's administrator, password recovery codes, backups, the first commons.
- No email: invitations are links to copy, a forgotten password is replaced with a recovery code, a temporary password from the commons' owner or `pnpm reset-password`.
- Daily local backups and `pnpm restore-backup`.
- Read-only public demo mode (`DEMO_READONLY=true`).
- Removed everything that belonged to the hosted service: plans and billing, the platform admin, the member page with personal codes, analytics and the presentation site (now separate, at razes.ro).
