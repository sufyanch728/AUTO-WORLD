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
| `npm run test:e2e`         | Playwright end-to-end suite (builds and seeds its own)  |
| `npm run seed`             | Demo cars, settings and leads (`-- --reset` to redo)    |
| `npm run db:indexes`       | Create the indexes declared in the models (SRS 8.6)     |
| `npm run db:backup`        | Back up the database to `backups/<timestamp>`           |
| `npm run db:restore`       | Restore a backup (`-- --from <folder>`, verified)       |
| `npm run db:report`        | Read-only summary of the data (`-- --save` to keep it)  |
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
scripts/          seed, db:indexes, db:backup, db:restore, db:report, create-admin, deactivate-admin
tests/            unit and integration (Vitest), e2e (Playwright), all on in-memory MongoDB
docs/             SRS, administrator guide, operations and launch guide
```

## Delivery phases (SRS 16)

1. **Project foundation - done**
2. **Design system and shell - done**
3. **Data layer and seed - done**
4. **Public homepage - done**
5. **Inventory and vehicle detail - done**
6. **Comparison, favourites and lead forms - done**
7. **Admin authentication - done**
8. **Admin dashboard and inventory - done**
9. **Lead management and settings - done**
10. **QA, hardening and launch - done** (see [docs/operations.md](docs/operations.md))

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

## Chat assistant (optional)

A floating chat bubble on every public page answers questions about stock, offers
test-drive slots and passes leads to the sales team. It only appears when the chosen
provider's key is set:

| Setting             | Purpose                                                      |
| ------------------- | ------------------------------------------------------------ |
| `CHAT_PROVIDER`     | `gemini` (default, free tier) or `claude`                    |
| `GEMINI_API_KEY`    | Free key from https://aistudio.google.com/apikey             |
| `GEMINI_MODEL`      | Optional; defaults to `gemini-3.5-flash`                     |
| `ANTHROPIC_API_KEY` | For `CHAT_PROVIDER=claude`, from https://platform.claude.com |
| `CHAT_MODEL`        | Optional; defaults to `claude-haiku-5-5`                     |
| `CHAT_IP_SALT`      | Random text mixed into visitor IPs before hashing            |

Restart the server (or redeploy) after changing these: the bubble is part of the
prerendered page shell.

- `POST /api/chat` (`src/app/api/chat/route.ts`) takes the visible conversation (last 20
  messages, 1,000 characters each). Visitors are limited to 20 messages per 10 minutes and
  150 per day. Nothing is stored apart from leads the visitor asks to send.
- The tools in `src/lib/chat/tools.ts` reuse the website's own services: `search_inventory`,
  `get_car_details`, `get_test_drive_slots` and `save_lead`. Prices and slots therefore always
  match the site, and the assistant cannot offer a slot the booking form would refuse.
- Leads go to the existing queues: test drives to Admin → Test drives (marked "via the chat
  assistant"), callbacks and questions to Admin → Enquiries (source "chat assistant"). They
  use the same validation, duplicate detection, notification emails and the public-form
  limit of 5 leads per 10 minutes. Only a name and a mobile number are asked for.
- The instructions (`src/lib/chat/prompt.ts`) are built from site settings: dealership name,
  phone, WhatsApp, address, hours and currency. The assistant replies in the visitor's
  language (including Roman Urdu), understands lakh and crore, never promises prices or
  financing, and never calls a request a confirmed booking.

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

## Admin inventory (SRS 5.10)

- `/admin` shows listing counts by status, new enquiries, pending test drives, the 5 latest
  enquiries and confirmed test drives for the next 7 days (flagged when the car has since
  left Available).
- `/admin/cars` lists every listing, Draft and Archived included, with search by title or
  stock number and status filters. New listings start as Drafts and need only a title.
- Edits send the `updatedAt` value the page loaded; if someone else saved in between, the
  save is refused with a conflict (409) instead of overwriting their change. A public
  listing must keep everything required for publishing.
- Status changes follow SRS 8.4.1 only (`POST /api/admin/cars/{id}/status`), are recorded
  in the listing's history and are refused, with a list of what is missing, until the
  publication fields and a primary image exist. Leaving Available warns about open
  test-drive requests; they are never cancelled automatically.
- Delete removes the listing and its images only when no enquiry or test-drive request
  refers to it; otherwise it archives the listing so those records keep their vehicle details.
- Changing a slug keeps the old one as a permanent redirect. Every admin change expires the
  public car cache at once.
- `/admin/preview/cars/{id}` shows any listing, Draft included, exactly as the public page
  will (forms disabled). It needs a session and is never indexed.
- Images upload straight from the browser to Cloudinary with a signature from
  `POST /api/admin/uploads/signature`; the API secret stays on the server. On save, each new
  image is looked up through the Cloudinary Admin API, so its URL, size and format come from
  Cloudinary, and it must be in `CLOUDINARY_UPLOAD_FOLDER` and meet BR-016 (JPEG, PNG, WebP
  or AVIF, 10 MB, 20 per listing). Removed images are deleted after the save.
- Without the `CLOUDINARY_*` variables, `npm run dev` stores uploads in `public/uploads/cars`
  instead (git-ignored; the format is checked from the file's bytes), so photos can be added
  from your computer with no account. A production build never does this: there, without
  Cloudinary, everything except adding images still works.

## Leads and settings (SRS 5.11, 5.12)

- `/admin/enquiries`: newest first, filter by status, type and received date (calendar days
  in the business timezone), search by name, email or phone (a local number such as
  `0300 1112233` finds the stored `+92300…`). The detail page shows the message, contact
  links (call, WhatsApp, email), the linked car (live listing, or its snapshot once
  deleted), status actions along SRS 8.4.2, an internal note and the history.
- `/admin/test-drives`: open requests (Pending and Confirmed) in appointment order by
  default, filter by status and requested date, search by name or phone. Requests whose car
  has left Available are flagged; they are never cancelled automatically. Confirming over
  another Confirmed request for the same car returns a 409 overlap warning and needs a second
  confirmation; Completed is possible only after the slot has started. With email set up,
  the customer is emailed when a request is confirmed, rejected or cancelled.
- Every lead status change is appended to its history with the acting administrator. Updates
  carry the version the page loaded (409 when stale). Enquiries and test-drive requests can
  be deleted permanently for data-deletion requests (FR-CRM-010).
- `/admin/settings` edits every group in SRS 8.3.4: dealership identity and logo, contact
  details and opening hours, social links, currency, locale, timezone and mileage unit,
  inventory options, the test-drive policy, lead notifications and consent, and homepage
  content. Empty optional values hide their feature on the site. Changing the currency asks
  for confirmation and never converts stored prices. Saving expires the settings cache, so
  the public site shows the change on the next request. Logo and hero images use the same
  signed Cloudinary uploads as vehicle images.
- Admin dates are shown in the business timezone and locale from settings.

## Security, logging and operations (SRS 11, 13, 15)

- Every response carries a Content-Security-Policy (`src/config/security.ts`), HSTS and
  anti-framing headers. Local and staging deployments are never indexed; production is
  indexed when `SITE_INDEXING=on` (or on Vercel production).
- Server logs are JSON lines with timestamp, level, event and request ID, without personal
  data (`src/lib/logger.ts`); unexpected errors are caught in `src/instrumentation.ts`.
  `GET /api/health` reports database reachability for uptime monitors.
- `tests/integration/regression.test.ts` runs the SRS 14.3 regression scenarios through the
  real Route Handlers.
- `npm run test:e2e` runs the Playwright suite (`tests/e2e`) on desktop and phone viewports:
  browsing and search, the vehicle page, compare, favourites, enquiries, test drives, and
  the admin journeys (sign-in, vehicle CRUD and status changes, lead processing, settings).
  It starts an in-memory MongoDB, seeds it, builds and starts the app on port 3200. The
  first time, run `npx playwright install chromium`, or set `PLAYWRIGHT_CHANNEL=msedge` (or
  `chrome`) to use an installed browser. `E2E_SKIP_BUILD=1` reuses the last E2E build. CI
  runs it on every push to `main`.
- Deployment, backups and restore, monitoring, rollback and the production readiness
  checklist: [docs/operations.md](docs/operations.md). Guide for dealership staff:
  [docs/admin-guide.md](docs/admin-guide.md).

## Environment

See `.env.example` and SRS section 9.5. `src/lib/env.ts` validates server variables the
first time they are used and reports missing names without printing values.
