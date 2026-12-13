# Flatmate

Flatshare platform for Taiwan – find your next flatmate, not just a room. University project.
Full plan: [`docs/project-plan.md`](docs/project-plan.md).

**Live (main branch):** https://flatmate.46-250-252-8.sslip.io  ·  health: `/api/health`

## Stack
Next.js 15 (App Router, TypeScript) · Tailwind 4 · next-intl (zh-TW default, en) · PostgreSQL 17 + Prisma 6 · Docker.
Maps: Leaflet + OpenStreetMap. Images: sharp (resized to WebP, EXIF/GPS stripped). Push: web-push (VAPID).

## What's in the MVP
| Area | Where |
|---|---|
| Login: email magic link + LINE Login, onboarding with consent | `src/app/[locale]/login`, `welcome`, `api/auth/line/*`, `src/lib/auth.ts` |
| Profiles + lifestyle, avatar upload, `.edu.tw` verification | `profile`, `users/[id]`, `settings`, `src/app/actions/account.ts` |
| Listings: form, photos (max 10), Taiwan rental-condition badges, flatmates + invite link | `listings/*`, `src/app/actions/listing.ts`, `src/components/ListingForm.tsx` |
| Search: filters (price, district, MRT line/station, date, gender, language, badges), list + map | `search`, `src/lib/listings.ts` |
| Compatibility score (weights in one place) | `src/lib/compat.ts` |
| Chat (polling every 4 s) + notifications (email / web push / LINE) | `messages/*`, `src/app/actions/chat.ts`, `src/lib/notify.ts` |
| Reports + admin dashboard (reports, cheap-listing flags, bans) | `admin`, `src/app/actions/admin.ts` |
| PWA: manifest, service worker (offline fallback, push) | `src/app/manifest.ts`, `public/sw.js` |
| Privacy: approx. map location only, data export, account deletion | `src/lib/geo.ts`, `api/me/export`, `settings` |
| Legal drafts (need legal review!) | `src/content/legal.ts` |
| **Profile verification** (photo upload → live camera check with random poses → face match, in the browser) | `verify`, `src/components/verify/VerifyFlow.tsx`, `public/models/face` |
| **Automatic scam / fake-profile checks** (rules + AI on every listing & profile, reused-photo detection, admin review queue, payment details blocked in chat) | `src/lib/trust.ts`, `src/lib/photo-check.ts`, `src/lib/risk-patterns.ts` |
| Manual scam check (paste text + upload photos/screenshots) and lease explainer – in the Safety center | `safety/check`, `safety/lease` |
| **AI assistant** (chat bubble on every page: answers, finds rooms, checks listings, starts the agent) | `src/components/AssistantWidget.tsx`, `src/lib/assistant.ts` |
| AI outreach agent (contact → probe → report → fallback; household simulated by AI) | `ai/agent`, `src/lib/agent.ts` |

All UI texts live in `messages/zh-TW.json` and `messages/en.json` – always add a key to **both**.
MRT stations: `src/data/mrt.json` (from OpenStreetMap, ODbL).

## Configuration (server `.env`, all optional except the DB password)
| Variable | Effect |
|---|---|
| `POSTGRES_PASSWORD` | required |
| `RESEND_API_KEY`, `EMAIL_FROM` | real emails (login links, notifications). Without it there is no email login … |
| `DEV_LOGIN_LINKS=1` | … unless this is set: the login link is shown on screen (closed testing only, never for admins) |
| `LINE_CHANNEL_ID`, `LINE_CHANNEL_SECRET` | "Continue with LINE" (LINE Login channel, callback `https://<host>/api/auth/line/callback`) |
| `LINE_MESSAGING_TOKEN` | LINE notifications via the official account (users must add it as friend) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | web push (`npx web-push generate-vapid-keys`) |

Make someone admin (on the server):
`docker exec flatmate-db psql -U roomie -c "UPDATE \"User\" SET role='admin' WHERE email='name@example.com'"`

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

Server details (for the maintainer): deploy checkout `~/flatmate-deploy` (only touched by the deploy script; holds `.env` and `data/`),
containers `flatmate-web` + `flatmate-db`, HTTPS via the shared Caddy. Development happens in a separate checkout.

## Structure
```
src/app/[locale]/   pages (SSR), locale routing zh-TW | en
src/app/api/        route handlers (/api/health)
src/i18n/           next-intl config   ·   messages/*.json  all UI texts (add every string in BOTH languages)
src/lib/db.ts       Prisma client      ·   prisma/        schema + migrations
deploy/             server deploy script
```
