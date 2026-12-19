# Răzeș

**The register of a Romanian commons, kept up to date and without quarrels.** Răzeș is a free, open-source app for forest and pasture commons in Romania (*obști de moșneni / răzeși*, *composesorate*, *asociații urbariale*): the member register with shares and inheritances, general assemblies with quorum and votes, firewood and dividend distributions, and every document that gets signed. In Romanian and Hungarian.

[![License](https://img.shields.io/badge/license-AGPL--3.0-2563eb?style=for-the-badge&logo=gnu&logoColor=white&labelColor=555555)](LICENSE)
[![Price](https://img.shields.io/badge/price-free-16a34a?style=for-the-badge&logo=opensourceinitiative&logoColor=white&labelColor=555555)](#license)
[![Hosting](https://img.shields.io/badge/hosting-self--hosted-0f766e?style=for-the-badge&logo=homeassistant&logoColor=white&labelColor=555555)](#install)
[![Version](https://img.shields.io/badge/version-1.0.0-7c3aed?style=for-the-badge&logo=semanticrelease&logoColor=white&labelColor=555555)](CHANGELOG.md)
[![Windows](https://img.shields.io/badge/install-windows-0078d4?style=for-the-badge&logo=windows&logoColor=white&labelColor=555555)](docs/deployment/windows.md)
[![Docker](https://img.shields.io/badge/deploy-docker-2496ed?style=for-the-badge&logo=docker&logoColor=white&labelColor=555555)](docs/deployment/docker.md)
[![Next.js](https://img.shields.io/badge/next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white&labelColor=555555)](https://nextjs.org)
[![PostgreSQL](https://img.shields.io/badge/postgresql-%2F%20pglite-4169e1?style=for-the-badge&logo=postgresql&logoColor=white&labelColor=555555)](https://pglite.dev)

🇷🇴 [Citește în română](README.ro.md) · 🌐 [razes.ro](https://razes.ro) · ▶️ [Live demo (read-only)](https://demo.razes.ro)

![A general assembly in Răzeș: the quorum tape and the votes per agenda item](docs/screenshots/assembly.png)

## 📦 About

A Romanian commons is a group of families that own a forest or a pasture together, each with a share (or, in egalitarian commons, one equal right per member). Most of them still keep the register in Excel and on paper, argue at every general assembly about who owns how much, and lose court cases over badly counted quorums.

Răzeș keeps that register and does the counting. **Your data stays with you**: Răzeș runs on your own computer or server; nobody else, including its developers, ever sees it. It sends no email and needs no account anywhere.

## ✨ Features

- **Member register with shares**: import the validated list straight from Excel, every share in the statute's unit (stânjeni, ha, drepturi…) and as a percentage; shares are integers in micro-units, split with the largest-remainder method, so nothing is lost to rounding.
- **Register changes with documents**: inheritances, transfers, corrections, each with its certificate or act. Nothing is ever deleted; a mistake is reversed with a counter-entry.
- **Egalitarian commons** (*obști devălmașe*): one equal right per member, birth dates, the yearly update (who turns 18, deaths with their certificate) and the owners' table for the court.
- **General assemblies**: the attendance list frozen at convocation, check-in by name, the live quorum tape, votes per agenda item (by shares or one member – one vote; simple, absolute or two-thirds majority), convocation, minutes, letters and envelope labels, the 15-day challenge window.
- **Leadership and decisions**: mandates of the board and their end dates, adopted decisions followed up to completion.
- **Distributions**: firewood (m³) or dividends (lei), by shares or equally, with a per-member cap, withholding tax, delivery tracking and a signature sheet.
- **Documents archive**, **reports**, **full export** (Excel, JSON and every document in one zip), **journal** of every change.
- **Team**: the board edits, the auditor and the accountant read; invitations are links you send yourself; optional two-step sign-in with an authenticator app.
- **Romanian and Hungarian** everywhere: screens, printed documents, the demo.

| | |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Members and shares](docs/screenshots/members.png) |
| ![A member's history](docs/screenshots/member-history.png) | ![Firewood distribution](docs/screenshots/distribution.png) |

## 🚀 Install

| Where | How |
|---|---|
| **A Windows computer** (one office) | Download `Razes-Setup-<version>.exe` from [Releases](https://github.com/digitalcentrumro/razes/releases), run it, double-click the **Răzeș** icon. [Guide](docs/deployment/windows.md) |
| **A server, Docker** | `docker compose up -d` (with PostgreSQL) or one container with the built-in database. [Guide](docs/deployment/docker.md) |
| **Railway** | Deploys from the `Dockerfile`. [Guide](docs/deployment/railway.md) |
| **Any Linux server** | Node 24, `pnpm build && pnpm package`, systemd. [Guide](docs/deployment/vps.md) |

On first start, Răzeș opens a short setup: the administrator's account, password recovery codes, where the backups go, then the first commons. No configuration file is needed.

## ⚙️ Configuration

Everything is optional and described in [`.env.example`](.env.example): `DATABASE_URL` (PostgreSQL; empty = the built-in PGlite database), `RAZES_DATA_DIR`, `BETTER_AUTH_URL` (only for a fixed https address), backups (`RAZES_BACKUP_DIR`, `RAZES_BACKUP_KEEP`, optional encrypted S3 copy), the documents bucket and an archive limit.

Daily backups and restoring them: [docs/backup-si-restaurare.md](docs/backup-si-restaurare.md).

## 🧱 Tech stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui on Base UI · Drizzle ORM · PGlite (built-in) or PostgreSQL · Better Auth · Biome · Vitest.

```
src/app/app        the app (dashboard, members, register changes, assemblies, distributions, settings)
src/app/print      printable A4 documents
src/lib/domain     pure, unit-tested logic (shares, quorum, votes, distributions)
src/server         database, auth, repository (every query scoped to one commons), actions, backups
packaging/windows  the Windows launcher and installer
```

## 🛠️ Development

```bash
pnpm install
pnpm dev            # http://localhost:3000 → the setup opens on first visit
pnpm typecheck && pnpm lint && pnpm test && pnpm i18n:check
```

The built-in database is created in `./.data`. `DEMO_READONLY=true DATABASE_URL=pglite://memory pnpm dev` runs the read-only demo. See [TESTING.md](TESTING.md).

## 🤝 Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Security problems: [SECURITY.md](SECURITY.md). Never put real members' data in an issue.

## 📄 License

[AGPL-3.0](LICENSE) © 2026 DIGITAL CENTRUM SRL. Free to use, study, change and share. If you offer a changed Răzeș to others over a network, you must publish your changes under the same license.

Răzeș is a record-keeping tool. It is not legal, tax or accounting advice and does not replace official documents; the statute, the law and the people running the assembly decide.

Developed by **Digital Centrum S.R.L** · [www.digitalcentrum.ro](https://www.digitalcentrum.ro) · [contact@digitalcentrum.ro](mailto:contact@digitalcentrum.ro)
