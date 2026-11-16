# Flatmate – notes for AI assistants and new team members

Flatmate is a flatshare platform for Taiwan (university project). Plan: `docs/project-plan.md`. Setup + workflow: `README.md`.

## Rules
- Every UI string goes into **both** `messages/zh-TW.json` and `messages/en.json` (zh-TW is the default locale).
- Database changes: edit `prisma/schema.prisma`, then `npx prisma migrate dev --name <what>` and commit the migration folder.
  Never edit a migration that is already on `main`.
- Never show a listing's exact address or `lat`/`lng` publicly – only `latApprox`/`lngApprox` (see `src/lib/geo.ts`).
- Option keys (lifestyle, badges, report reasons) live in `src/lib/options.ts`; labels in `messages/*.json` under `opt.*`.
- Compatibility weights: `src/lib/compat.ts` (`COMPAT_WEIGHTS`).
- Server-only modules import `"server-only"`. Mutations are server actions in `src/app/actions/*`; uploads use route handlers.
- Work on a branch, open a PR. `main` deploys automatically to the server – don't push broken code there.
- No secrets in the repo. Server configuration lives only in the server's `.env`.

## Checks before a PR
`npm run typecheck && npm run build` (CI runs the same).
