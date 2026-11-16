# Project Plan: Flatshare Platform for Taiwan

> Name: **Flatmate** (working name was Roomie TW / 室友圈)
> One-liner: *WG-Gesucht for Taiwan* — a platform where people who already live in a shared apartment find their next flatmate, and people looking for a room find a home with people they actually get along with.

## 1. Why this project

**The gap**
- Taiwan has big rental portals (591, Rakuya, DDROOM), but listings are posted mostly by **landlords**. You rarely learn who you'd live with.
- Flatmate search happens in **Facebook groups**: unstructured, no profiles, no filters, scam-prone.
- International options (Roomster) are expensive and nearly empty in Taiwan. Expat platforms target foreigners only.
- No platform focuses on **tenant-posted rooms in shared apartments + flatmate matching**.

**Why it matters (SDG 11 – Sustainable Cities, SDG 10 – Reduced Inequalities)**
- Rent in Taipei is very high relative to young people's income. Sharing a full apartment (合租) is often cheaper and more livable than a tiny subdivided suite (套房).
- Connecting Taiwanese and international students/young professionals builds community.

## 2. Target users

| Persona | Need |
|---|---|
| **Room offerer** – tenants who already share an apartment | Fill the room quickly with someone compatible |
| **Room seeker** – students, young professionals, newcomers, international students | Affordable room, good flatmates, safe process |
| **Group former** – 2–3 people who want to rent a whole apartment together | Find flatmates first, then an apartment |
| *(later)* Small landlords renting whole apartments to groups | Reach reliable groups of tenants |

**Launch market:** Taipei, around universities — Gongguan (NTU, NTUST), NTNU, NCCU. Bilingual from day one.

## 3. Product requirements

One **server-rendered website** that also works as an **installable mobile web app (PWA)**. Mobile-first.

### P0 – MVP
1. **Accounts**: email (magic link) or **LINE Login**; optional badges: university email (`.edu.tw`), phone.
2. **Profiles**: photo, age range, occupation/school, languages; lifestyle (sleep, cleanliness, cooking, guests, smoking, pets, noise, WFH); bio.
3. **Room listings (posted by tenants)**
   - Room: rent (NT$), utilities (incl. electricity price per kWh), deposit, size (坪), available from, minimum stay, furnished.
   - Apartment: district, nearest MRT station, number of flatmates, shared spaces.
   - **Current flatmates**: linked profiles or short descriptions.
   - **Rental conditions** as clear badges: household registration allowed (可入籍), rent can be declared for tax (可報稅), rent subsidy possible (可申請租金補貼), contract type (separate / sublet with consent / unclear).
   - Up to 10 photos.
4. **Search & filter**: price, district, MRT line/station, available date, household gender preference, language, rental-condition badges. List + map view. **Compatibility score** per listing.
5. **Messaging**: in-app chat; email + LINE notification for new messages.
6. **Safety basics**: report button (listings, profiles, messages); safety tips before first viewing; admin dashboard to review reports and remove content.
7. **Bilingual UI**: Traditional Chinese (default) and English.
8. **PWA**: installable, offline for loaded pages, push notifications (Android; iOS 16.4+ when installed).

### P1 – after launch
9. "Looking for a room" profiles · 10. Group search · 11. Saved searches + alerts · 12. Flatshare toolkit (house agreement 合租公約, contract + move-in/out checklists) · 13. Mutual reviews after a confirmed stay.

### P2 – later
14. More cities · 15. Landlord accounts · 16. Partnerships (university offices, student associations, tenant advisory orgs) · 17. Expense splitting.

### Out of scope
Payments/deposits via the platform · acting as broker or contract party · short-term/tourist rentals.

## 4. Technical architecture

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router), TypeScript – SSR for SEO and fast mobile first load |
| Styling | Tailwind CSS (+ shadcn/ui) |
| Database | PostgreSQL + Prisma (PostGIS for map queries later) |
| Auth | Auth.js – email magic link + LINE Login (OAuth) |
| Files | S3-compatible storage (Cloudflare R2 / Supabase Storage), resize on upload |
| Realtime chat | websockets (Supabase Realtime / Pusher / own) |
| Email | Resend (or SES) |
| LINE notifications | LINE Messaging API (LINE Notify was discontinued in 2025) |
| Maps | Leaflet + OpenStreetMap; MRT data from TDX / open data |
| i18n | next-intl (zh-TW / en) |
| PWA | manifest + service worker (Serwist) + Web Push (VAPID) |
| Hosting | our own VPS with Docker (this repo's deploy pipeline) |
| Monitoring | Sentry + Plausible/Umami |

Listing pages and search results are server-rendered; filters, chat and map are client components. Design for 375 px first.
Lighthouse targets: Performance ≥ 85 on mobile, PWA installable, Accessibility ≥ 90.

### Data model
See `prisma/schema.prisma` (first version of the draft). Still to add: SavedSearch, Review (P1).
**Privacy:** the exact address is never public; only district + rounded map area. The offerer shares the exact address in chat.

### Compatibility score (0–100)
- Compare seeker profile with each current flatmate on sleep schedule, cleanliness, cooking, guests, smoking, pets, noise, languages.
- Weighted distance per attribute → average across flatmates → score. Hard filters (e.g. smoking = no) exclude instead of score.
- Weights live in config so they can be tuned.

### Search
Postgres full-text search on title/description (Chinese tokenization via `pg_trgm` or `zhparser`) + structured filters + radius search around MRT stations.

## 5. Trust, safety & legal
- **Scams:** warn about common scams (deposit before viewing, "I'm abroad, send money"), flag prices far below district median, rate-limit new accounts.
- **Verification:** `.edu.tw` and phone badges; ID verification later.
- **Moderation:** report flow + admin dashboard; remove discriminatory listings beyond reasonable household preferences.
- **PDPA (個人資料保護法):** privacy policy (zh-TW + en), consent at signup, data export/deletion, minimal data.
- **Subletting:** legality depends on law and the rental contract; listings must state the contract type; recommend separate contracts. **Legal review before launch.**
- **Platform role:** terms state we only connect users and are not a broker or contract party.

## 6. Go-to-market
1. Seed manually: help people from university Facebook groups re-post listings (weeks 1–4).
2. Campus launch: NTU / NTUST / NTNU / NCCU, student associations, international offices, QR posters.
3. Timing: before semester start / move-out peaks (June–August, January–February).
4. Share-friendly listings: preview cards for LINE / Instagram / Facebook.
5. Content/SEO: guides in Chinese and English.

## 7. Milestones
| Week | Goal |
|---|---|
| 1 | Repo, Next.js setup, DB schema, auth (email + LINE), i18n skeleton, deploy pipeline |
| 2 | Profiles + listing creation (photos, badges), listing detail page (SSR) |
| 3 | Search & filters, map view, compatibility score |
| 4 | Chat + email/LINE notifications, report flow, admin dashboard |
| 5 | PWA, mobile polish, safety tips, privacy policy |
| 6 | Closed beta (~30 users, one university), bug fixes, seed 20+ listings |
| 7–8 | Public launch in Taipei, P1 features based on feedback |

## 8. Team roles (suggestion)
Product/PM · Frontend · Backend · Growth/Community · (shared) Design.

## 9. Success metrics
Supply: 50 active Taipei listings within 4 weeks of launch · Demand: weekly active seekers, messages per listing · Outcome: 20% of listings marked "filled" in the first 2 months · Trust: reports per 100 listings, median response time < 24 h.

## 10. Risks & mitigations
| Risk | Mitigation |
|---|---|
| Cold start | One area, manual seeding, campus partnerships |
| Facebook groups are "good enough" | Better filters, profiles, compatibility score, badges, safety |
| Scams / fake listings | Verification, reporting, price anomaly flags, moderation |
| Legal issues around subletting / brokerage | Legal review, clear contract-type labels, no payments |
| Flatshares less common than subdivided suites | Group search; allow 分租 rooms with clear shared-space info |
| Team bandwidth | Strict P0 scope, iterate |

## 11. Open questions
Final name and domain · Supabase vs. separate services · landlord listings in MVP? · who handles reports? · pilot university?

## 12. Definition of done for the MVP
- [ ] A tenant can sign up (email or LINE), create a profile and publish a room listing with photos and badges in under 5 minutes on a phone.
- [ ] A seeker can filter by price, district, MRT and badges, see a compatibility score and message the offerer.
- [ ] Listing pages are server-rendered and show a proper preview when shared on LINE.
- [ ] Installable as PWA on Android and iPhone.
- [ ] All UI available in Traditional Chinese and English.
- [ ] Reports can be submitted and handled in the admin dashboard.
- [ ] Privacy policy and terms published; legal review done.
