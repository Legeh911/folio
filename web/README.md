# Folio — web app

Next.js 16 (App Router) + TypeScript + Postgres (Prisma) + Auth.js. Replaces the static pages at the repo root, which stay as the design reference until every page is ported.

## Setup

```bash
cd web
npm install
npm run setup                   # creates .env with a random AUTH_SECRET (required — sign-in fails without it)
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

`npm test` (Vitest — permission, social and server-action tests run against the seeded DB and clean up after themselves), `npm run typecheck`, `npm run lint`.

## Status

- [x] Phase 0: scaffold, schema, seed, theme tokens, app shell
- [x] Auth: sign up, sign in, sign out, route protection
- [x] Home dashboard on real data
- [x] Rooms: directory, create (with first book + email invites), room page tabs, join / request access / approve / leave, add book
- [x] Library: My Library (filters, collections), public catalog, book page, EPUB/PDF upload with metadata + cover extraction
- [x] Reader: epub.js / pdf.js, themes & font prefs saved to your account, progress + reading sessions, private notes or room highlights from a selection
- [x] Onboarding: interest picker after sign-up (`/welcome`), room suggestions from interests
- [x] Phase 2 social: chapter threads, replies (one level of nesting), likes, highlight conversations, reviews,
      follows, profiles with public activity, Discover, search, Discussions feed, settings (profile, interests,
      privacy, notification prefs, reader defaults, account deletion)
- [x] Phase 3: invitations (email + shareable link, accept/decline at `/invite/[token]`, sign-in returns you there),
      members & moderation page (`/rooms/[slug]/members`: roles, remove, transfer ownership, join requests, room settings),
      reporting threads/replies/highlights with a hide/dismiss/restore queue, live updates over SSE (Postgres LISTEN/NOTIFY),
      notification emails via Resend (`RESEND_API_KEY`; logged to the console when unset, opt-in under Settings)
- [ ] Phase 4: competitions
- [ ] Production: set the `S3_*` env vars for S3/R2 (local disk is used otherwise)

## Storage

`src/server/storage.ts` picks a driver at startup: **S3/R2** when `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`
are set, otherwise **local disk** under `web/storage/` (git-ignored). Files are always private and are served through
`/api/books/:id/file|cover`, which checks `canReadBookFile` first (S3 responses are 5-minute signed redirects).
