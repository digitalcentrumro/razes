# Contributing to Răzeș

Thank you for helping. Răzeș is used by real commons to keep legal records, so correctness and clarity come first.

## Before you start

- **Never put real people's data** (members' names, addresses, shares, documents) in an issue, a pull request, a test or a screenshot. Use the example commons (`DEMO_READONLY=true DATABASE_URL=pglite://memory pnpm dev`) or made-up data.
- For anything larger than a fix, open an issue first so we can agree on the approach.

## Setup

```bash
pnpm install          # Node 24, pnpm 9
pnpm dev              # http://localhost:3000
```

## Checks (all must pass)

```bash
pnpm typecheck
pnpm lint             # Biome; `pnpm format` fixes formatting
pnpm test             # Vitest, including database tests on a throwaway PGlite
pnpm i18n:check       # every Romanian text has its Hungarian translation
```

## Conventions

- **Romanian is the source language.** Wrap visible text in `t("…")` (server: `await getT()`, client: `useT()`), and add the Hungarian translation in `src/i18n/hu/*.ts`. Labels outside components: `i18nKey("…")`.
- **Every query is scoped to one commons** (`organizationId`), through `src/server/repo.ts` and `requireOrg()` / `orgContext()`.
- **Writes go through `run()`** (`src/server/actions/_run.ts`): it checks the session, the role (read-only colleagues and the public demo change nothing) and maps errors.
- **The register is a ledger**: shares change only through mutations with their document; nothing is deleted, mistakes are reversed with a counter-entry. Shares are integer micro-units.
- **Pure logic** (shares, quorum, votes, distributions) lives in `src/lib/domain` with unit tests.
- **Schema changes**: edit `src/server/db/schema.ts`, then `pnpm db:generate`; migrations run at start.
- Plain language in the UI: people who use Răzeș are often older and not used to computers.

## Pull requests

Small, focused, with a clear description of what changes for the people who use the app. Add or update tests for logic changes.

By contributing, you agree that your contribution is licensed under the [AGPL-3.0](LICENSE).
