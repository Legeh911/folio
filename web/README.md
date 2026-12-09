# Folio — web app

Next.js 15 (App Router) + TypeScript + Postgres (Prisma) + Auth.js. Replaces the static pages at the repo root, which stay as the design reference until every page is ported.

## Setup

```bash
cd web
npm install
cp .env.example .env            # then set AUTH_SECRET (npx auth secret) and DATABASE_URL
docker compose up -d            # or point DATABASE_URL at any Postgres
npm run db:migrate              # apply migrations
npm run db:seed                 # demo data from the original mockups
npm run dev
```

Demo login: `abena@folio.test` / `folio-demo` (other seeded users: kwame, akosua, efua, kofi, ama — same password).

## Layout

| Path | Purpose |
|---|---|
| `prisma/schema.prisma` | Full data model (users, books, shelves, annotations, rooms, discussions, moderation, competitions) |
| `prisma/seed.ts` | Recreates the mockup data |
| `src/server/permissions.ts` | **All access rules.** Every query/action that touches rooms or annotations must use these helpers |
| `src/server/auth.ts` | Auth.js config, `requireUserId()` |
| `src/server/actions/` | Server Actions (mutations) |
| `src/server/queries/` | Read functions for server components |
| `src/app/(app)/` | Authenticated pages, sharing the sidebar/topbar layout |
| `src/lib/placeholder.ts` | Generated covers/avatars (ported from the legacy `app.js`) |

## Scripts

`npm test` (Vitest — the permission tests run against the seeded DB), `npm run typecheck`, `npm run lint`.

## Status

- [x] Phase 0: scaffold, schema, seed, theme tokens, app shell
- [x] Auth: sign up, sign in, sign out, route protection
- [x] Home dashboard on real data
- [ ] Library + uploads (S3/R2 presigned), reader (epub.js / pdf.js), rooms CRUD — Phase 1 remainder
- [ ] Social, notifications & moderation, competitions — Phases 2–4
