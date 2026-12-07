# Car Dealership Platform

Single-dealership showroom and lead-management web app, built to **SRS v1.1**
(`Car_Dealership_SRS_v1.1.pdf`). Requirement IDs such as `FR-CAT-001` should be referenced in
issues, commits and tests.

## Stack

Next.js 16 (App Router, Cache Components) · TypeScript (strict) · Tailwind CSS 4 · Zod ·
MongoDB Atlas + Mongoose · Auth.js v5 · Cloudinary · Vitest · Playwright

> Next.js 16 renamed `middleware.ts` to `proxy.ts`. Proxy is only an early redirect for
> `/admin`; every admin page and route still checks the session itself (FR-AUTH-004).

## Getting started

```bash
nvm use            # Node 22.12+
npm install
cp .env.example .env.local   # fill in values
npm run dev                  # http://localhost:3000
```

## Scripts

| Script                     | What it does                                            |
| -------------------------- | ------------------------------------------------------- |
| `npm run dev`              | Development server                                      |
| `npm run build`            | Production build                                        |
| `npm run lint`             | ESLint (Next.js + TypeScript rules, Prettier-safe)      |
| `npm run typecheck`        | Route type generation, then `tsc --noEmit`              |
| `npm run format`           | Prettier write (with Tailwind class sorting)            |
| `npm run format:check`     | Prettier check (used in CI)                             |
| `npm test`                 | Vitest unit and integration tests (in-memory Mongo)     |
| `npm run seed`             | Demo cars, settings and leads (`-- --reset` to redo)    |
| `npm run db:indexes`       | Create the indexes declared in the models (SRS 8.6)     |
| `npm run admin:create`     | Create an administrator (`--reset-password` to recover) |
| `npm run admin:deactivate` | Deactivate an administrator (`--reactivate` to undo)    |
| `npm run check`            | Lint, typecheck, format check and tests together        |

## Project layout (SRS 9.3)

```
src/
  app/            routes: (public), admin, api
  components/     layout, home, cars, forms, admin, ui
  config/         constants (limits, enums, status transitions) and settings defaults
  lib/            env, db, auth, cloudinary, rate limit, email, utilities
  models/         Mongoose schemas and indexes
  services/       data reads and business logic
  validations/    Zod schemas (single source of truth for input and settings)
  types/          shared types (API response contract)
scripts/          seed, db:indexes, create-admin, deactivate-admin
tests/            unit, integration, e2e
```

## Delivery phases (SRS 16)

1. **Project foundation - done**
2. **Design system and shell - done**
3. **Data layer and seed - done**
4. **Public homepage - done**
5. **Inventory and vehicle detail - done**
6. **Comparison, favourites and lead forms - done**
7. **Admin authentication - done**
8. Admin dashboard and inventory
9. Lead management and settings
10. QA, hardening and launch

## Data

- `src/models` holds the Mongoose schemas for `cars`, `enquiries`, `testDriveRequests`,
  `adminUsers` and the single `siteSettings` document, with the SRS 8.6 indexes.
- `src/validations` holds the Zod schemas. Every write is validated there first; the
  Mongoose rules are a last line of defence. `getPublicationIssues` implements BR-003.
- `getSiteSettings()` reads settings inside `use cache` (tag `site-settings`) and fills
  missing values with defaults (FR-SET-005). Without `MONGODB_URI` it serves defaults, so
  builds work without a database.
- Production does not build indexes on connect: run `npm run db:indexes` after a schema change.
- Seed data uses stock numbers `SEED-*` and lead emails `@example.test`; `--reset` removes only
  those. Seed images are local placeholders; real listings use Cloudinary.

## Public API (SRS 7.4)

- `GET /api/cars` takes the same query parameters as `/cars` (`q`, `brand`, `body`, `fuel`,
  `transmission`, `condition`, `minPrice`, `maxPrice`, `minYear`, `maxYear`, `maxMileage`,
  `status`, `sort`, `page`, `perPage`) and returns public fields with pagination `meta`.
- `GET /api/cars/:slug` returns one listing; an old slug answers `308` with `redirectTo`.
- Every response carries `requestId` and an `x-request-id` header.
- `src/proxy.ts` gives `/cars/:slug` real status codes before rendering: `308` for an old
  slug, `404` for an unknown or hidden listing. With Cache Components the page itself can
  only stream a noindex not-found page or a client-side redirect for slugs it did not
  prerender. Without a database the proxy steps aside.

## Leads, compare and favourites

- `POST /api/enquiries` and `POST /api/test-drives` share one pipeline (`src/lib/public-form.ts`):
  same-origin check, 16 KB JSON limit, honeypot field and 3-second minimum completion time,
  optional Turnstile, Zod validation, rate limit (5 per IP per 10 minutes, BR-015), then the
  save. Identical submissions within 2 minutes return the original record (FR-ENQ-009).
- `GET /api/test-drives/slots?carId=&date=` lists valid slots for a date; without `date` it
  lists bookable dates. Slots come from the test-drive policy in the business timezone
  (`src/lib/test-drive-slots.ts`), and the submission is checked against the same function.
- Rate-limit counters live in Upstash Redis when `RATE_LIMIT_STORE_URL`/`_TOKEN` are set,
  otherwise in the MongoDB `rateLimits` collection (TTL index; run `npm run db:indexes`).
  Client addresses are hashed. If the store is down, requests are allowed and logged.
- Email is optional: set `EMAIL_SERVER` (SMTP URL) and `EMAIL_FROM`, plus a notification
  address in settings. Emails are sent after the response; failures never undo a save.
- Compare (max 3) and Favourites are stored in `localStorage` as slugs. The pages carry
  them in the URL (`/compare?cars=a,b`) so the server renders them and comparisons can be
  shared; listings that stop being public are removed with a notice.
- Analytics events (SRS 7.5) go to `window.cdAnalytics` if a provider sets it; otherwise
  they are discarded.

## Admin access (SRS 5.9, 11.1)

- Create the first administrator: `npm run admin:create -- --email you@example.com --name "Your Name"`.
  The password is asked for without echoing (or read from `ADMIN_PASSWORD` in automation),
  never taken as an argument. There is no public sign-up.
- Sign in at `/admin/login`. Auth.js (credentials, JWT session in an HttpOnly, SameSite=Lax
  cookie) issues the session; it lasts `ADMIN_SESSION_MAX_AGE_HOURS` (default 8) from sign-in.
- `src/lib/admin-session.ts` is the only way admin code reads the session: `requireAdmin()` in
  pages and server actions, `requireAdminApi()` in Route Handlers (401 without a session, 403
  for a cross-origin write). Each request re-reads the account, so deactivating an
  administrator or changing a password ends existing sessions on their next request.
  `src/proxy.ts` only redirects early when there is no session cookie at all.
- Sign-in failures show one message whatever the cause and are limited to 5 per IP and email
  (and 20 per IP) per 15 minutes; successful sign-ins do not count. Passwords are bcrypt,
  cost 12, 12 to 72 characters.
- Production needs `AUTH_SECRET`, plus `AUTH_URL` or `AUTH_TRUST_HOST=true` outside Vercel.

## Environment

See `.env.example` and SRS section 9.5. `src/lib/env.ts` validates server variables the
first time they are used and reports missing names without printing values.
