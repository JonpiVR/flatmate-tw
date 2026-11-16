# Roomie TW / 室友圈

Flatshare platform for Taiwan – find your next flatmate, not just a room. University project.
Full plan: [`docs/project-plan.md`](docs/project-plan.md).

**Live (main branch):** https://roomie.46-250-252-8.sslip.io  ·  health: `/api/health`

## Stack
Next.js 15 (App Router, TypeScript) · Tailwind 4 · next-intl (zh-TW default, en) · PostgreSQL 17 + Prisma 6 · Docker.

## Local development
Needs Node 22 and Docker.
```bash
cp .env.example .env
docker compose -f docker-compose.dev.yml up -d     # Postgres on :5432
npm ci
npx prisma migrate dev                              # apply migrations
npm run dev                                         # http://localhost:3000
```
Before opening a PR: `npm run typecheck && npm run build`.

## Workflow (how we work together)
1. `git pull`, then create a branch: `git switch -c feature/<short-name>`.
2. Commit small, push the branch, open a **Pull Request** against `main`.
3. CI (GitHub Actions) runs typecheck + build. At least one teammate reviews. Merge when green.
4. **Merging to `main` deploys automatically** (within ~1 minute) – see below. Don't push straight to `main`.

Database changes: edit `prisma/schema.prisma`, run `npx prisma migrate dev --name <what>`, commit the new
`prisma/migrations/*` folder. Migrations run automatically on deploy – never edit a migration that is already merged.

## Deployment
The server polls `origin/main` every minute (`deploy/deploy.sh`, cron). On a new commit it builds the Docker image
(this includes typecheck + build) and restarts the app. **If the build fails, the old version keeps running** and
the failure is logged in `data/deploy.log` on the server. No secrets live in GitHub; server secrets are in `.env` on the server only.

Server details (for the maintainer): app `~/roomie-tw`, containers `roomie-web` + `roomie-db`, HTTPS via the shared Caddy.

## Structure
```
src/app/[locale]/   pages (SSR), locale routing zh-TW | en
src/app/api/        route handlers (/api/health)
src/i18n/           next-intl config   ·   messages/*.json  all UI texts (add every string in BOTH languages)
src/lib/db.ts       Prisma client      ·   prisma/        schema + migrations
deploy/             server deploy script
```
