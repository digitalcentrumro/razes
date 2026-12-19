# TESTING — Răzeș

`pnpm dev` → http://localhost:3000. A desktop window at least 1280 px wide. The built-in database lives in `./.data`; to start from zero, stop the server and delete `.data`. If PGlite fails with "Aborted()" (two processes opened it, or the server was killed mid-write), move `.data/pglite` aside.

Automated: `pnpm typecheck && pnpm lint && pnpm test && pnpm i18n:check`.

## First start (empty `.data`)
- [ ] `/` → `/autentificare` → `/configurare`: language, administrator account, 8 recovery codes (copy, download, print; "Continuă" only after the checkbox), the backups folder, then **Creez obștea**
- [ ] Reload in the middle of step 3: back on the codes step, asking for the password
- [ ] `/configurare` after setup → `/app`; `/inregistrare` → "Contul se face cu o invitație"; `POST /api/auth/sign-up/email` → 403 `SIGNUP_CLOSED`

## Team, without email
- [ ] Setări → Echipă → invite an address → the dialog shows the link; **Copiază linkul** on the pending invitation
- [ ] Open the link signed out → create the account with that address (allowed: the invitation exists) → accept → in the commons with the chosen role
- [ ] **Parolă temporară** on a colleague → shown once → the colleague signs in with it → `/app/parola-noua` before anything else → new password → in the app
- [ ] An administrator cannot give a temporary password to the owner, nor to someone who is also in a commons they do not run
- [ ] `/parola-uitata` with a recovery code (spaces and capitals do not matter) → new password; the code works once
- [ ] `pnpm reset-password <email>` (server stopped when using the built-in database) → temporary password

## Register, assemblies, distributions
- [ ] Import members from Excel (upload or paste; tab, semicolon, decimal comma), preview, error rows, undo
- [ ] Inheritance with 1/3 quotas, transfer, correction, reversal (counter-entry; blocked once the share was passed on)
- [ ] Convene an assembly → check-in by name + Enter → quorum tape → votes per item → close (chair, secretary) → minutes, convocation, letters, labels
- [ ] Distribution of firewood by shares with a cap; money with 10 % tax; approve → tick deliveries; phone delivery screen
- [ ] Egalitarian commons: birth dates, `/app/tabel-anual` (turning 18, deaths), the yearly table for the court
- [ ] A read-only colleague: sees and prints everything; the assembly room and distribution sheets are locked; any change answers "Ai acces doar pentru citire"

## Installation
- [ ] Contul meu → **Instalare** (first account only): open/close registration, **Fă un backup acum** (a `.jsonl.gz` in the backups folder), network addresses, version check
- [ ] `pnpm restore-backup <file>` into a new data folder → the same data; refused on a database that already has accounts
- [ ] `pnpm build && pnpm package` → `node dist/razes/server.js` with `RAZES_DATA_DIR` → setup on a new folder (`secret.key` and `pglite` appear)
- [ ] Windows: `packaging/windows/build.ps1` → installer → desktop icon → Edge app window; Start menu: stop, local network on/off, backups folder

## Read-only demo
- [ ] `DEMO_READONLY=true DATABASE_URL=pglite://memory pnpm dev` → any page → `/demo` → signed in as "Vizitator demo" in the composesorat; switch to the egalitarian obște
- [ ] The banner, the tour; printing and Excel export work
- [ ] Writes refused: `POST /api/auth/change-password`, `/api/auth/two-factor/enable`, `/api/documents`, `/api/registry/spreadsheet` → 403; actions → "Demo-ul este doar de citit…"

## Languages and devices
- [ ] RO | HU switch: menus, tables, dialogs, toasts, print documents; `?lang=ro` on a print page
- [ ] Phone (< 1024 px): bottom tab bar, tappable lists, bottom-sheet dialogs, nothing scrolls sideways; print pages scale the A4 page

## Known limitations
- Native date inputs follow the browser locale.
- The attendance list is frozen at convocation; a draft list can be refreshed.
- Dividend withholding (10 %) is a calculation aid, not tax advice.
