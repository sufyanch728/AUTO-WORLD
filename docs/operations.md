# Operations and launch guide

For the developer or technical owner who deploys and runs the site (SRS 15). Day-to-day
use of the admin is in [admin-guide.md](admin-guide.md).

## Environments (SRS 15.1)

| Environment       | Database and services                                   | Indexing                                      |
| ----------------- | ------------------------------------------------------- | --------------------------------------------- |
| Local             | `.env.local`, seed data only                            | Off (default)                                 |
| Preview / staging | Its own database, Cloudinary folder and credentials     | Off (`SITE_INDEXING` unset)                   |
| Production        | Production database and secrets, HTTPS, backups, alerts | On (`SITE_INDEXING=on`, or Vercel production) |

When indexing is off, every response carries `X-Robots-Tag: noindex, nofollow` and
`robots.txt` disallows everything. The admin area is never indexed.

## Environment variables

All variables are listed with comments in [`.env.example`](../.env.example). Keep secrets in
the hosting provider's environment settings, never in the repository.

| Variable                                                 | Required        | Notes                                                                     |
| -------------------------------------------------------- | --------------- | ------------------------------------------------------------------------- |
| `MONGODB_URI`                                            | Yes             | Atlas connection string; a separate database per environment              |
| `AUTH_SECRET`                                            | Yes             | At least 32 characters: `npx auth secret`                                 |
| `AUTH_URL` or `AUTH_TRUST_HOST=true`                     | Outside Vercel  | Site origin, or trust the proxy's host header                             |
| `ADMIN_SESSION_MAX_AGE_HOURS`                            | No (8)          | 1 to 72                                                                   |
| `CLOUDINARY_CLOUD_NAME`, `_API_KEY`, `_API_SECRET`       | Yes             | Without them, image uploads are disabled                                  |
| `CLOUDINARY_UPLOAD_FOLDER`                               | No              | A different folder per environment                                        |
| `NEXT_PUBLIC_SITE_URL`                                   | Yes             | Canonical origin, used in metadata, sitemap and emails; set at build time |
| `SITE_INDEXING`                                          | Production only | `on` in production outside Vercel                                         |
| `RATE_LIMIT_STORE_URL`, `_TOKEN`                         | Recommended     | Upstash Redis REST; empty uses MongoDB                                    |
| `EMAIL_SERVER`, `EMAIL_FROM`                             | No              | SMTP URL; without them no emails are sent                                 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | No              | Cloudflare Turnstile on public forms                                      |
| `LOG_LEVEL`                                              | No (`info`)     | `info`, `warn` or `error`                                                 |

`NEXT_PUBLIC_*` values and `SITE_INDEXING` are read at build time: rebuild after changing them.

## CI/CD (SRS 15.2)

- `.github/workflows/ci.yml` runs on every pull request and on `main`: lint, typecheck,
  format check, unit and integration tests (in-memory MongoDB) and a production build.
  On every push to `main` (and on demand) it also runs the Playwright end-to-end suite,
  which must pass before a production release.
- Protect `main`: require the CI check and a reviewed pull request.
- Connect the repository to the host (Vercel recommended) for preview deployments of pull
  requests and production deployments from `main` only.
- Node 22.12 or later (`.nvmrc`). Build with `npm run build`, start with `npm start`.

### First production deployment

1. Create the Atlas cluster (with backups on), the Cloudinary folder, the rate-limit store
   and the SMTP account. Set the variables above.
2. Deploy, then run against the production database:
   - `npm run db:indexes` to create the indexes (production does not create them on connect);
   - `npm run admin:create -- --email owner@dealership.example --name "Owner"`.
3. Sign in, fill in **Settings**, upload real, licensed images with alt text and publish
   the first listings.
4. Work through the readiness checklist below.

### Releases and rollback

- After a release that changes models, run `npm run db:indexes` (add `-- --drop` to remove
  indexes that are no longer declared, once the previous release is retired).
- Rollback: redeploy the previous successful production build from the host's dashboard.
  Keep database changes backward-compatible for one release, so the previous build still works.

## Security (SRS 11)

- Headers on every response (`next.config.ts`): Content-Security-Policy, HSTS,
  `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy and a permissions policy.
- The CSP is defined in `src/config/security.ts`. It allows Cloudinary images and uploads,
  Cloudflare Turnstile and the supported map embeds (Google Maps, OpenStreetMap, Bing
  Maps). Adding a third-party service means adding its origin there; settings refuse map
  links the policy would block. An analytics provider chosen later (SRS 17.2) also needs
  its origins added. Public pages are prerendered, so scripts use `'unsafe-inline'` rather
  than per-request nonces; there are no third-party scripts except Turnstile.
- Admin writes require a valid session and a same-origin request. Every request re-reads
  the account, so deactivation (`npm run admin:deactivate`) takes effect at once.
- Secrets stay server-side; client bundles were checked for them before launch (see below).
- Public forms: honeypot, minimum completion time, optional Turnstile, rate limit (5 per 10
  minutes per IP) and duplicate protection, which also holds for simultaneous double clicks.

## Logging and monitoring (SRS 13.2)

The server writes one JSON line per event to standard output, which the host collects:

```json
{
  "timestamp": "2026-12-07T10:00:00.000Z",
  "level": "error",
  "event": "enquiry.notification_failed",
  "requestId": "7196ebff-…",
  "error": { "name": "Error", "message": "…" }
}
```

- API responses carry the same `requestId`. Error pages show a reference (the `digest`
  field of `request.unhandled_error`), so a user's report can be matched to its log line.
- Customer details, passwords, tokens and secrets are never logged; error messages are
  scrubbed of email addresses, phone numbers and credentials as a safeguard.
- Events worth alerting on: `request.unhandled_error`, `*.save_failed`,
  `health.database_unreachable`, `rate_limit.store_unavailable`, `*.notification_failed`,
  `email.send_failed`, `cloudinary.delete_failed`, `spam.turnstile_failed`, and bursts of
  `auth.sign_in_failed` or `*.rate_limited`.
- Point an uptime monitor at `GET /api/health`: 200 when the app can reach the database,
  503 otherwise.

## Backups and restore (SRS 15.3)

1. **Primary:** MongoDB Atlas continuous backups or scheduled snapshots, with a retention
   that matches the approved privacy notice.
2. **Portable copy:** `npm run db:backup` writes every collection as Extended JSON plus a
   manifest of counts to `backups/<timestamp>` (or `-- --out <folder>`). Rate-limit
   counters are skipped. The folder contains personal data: store it encrypted, never
   commit it (`/backups` is git-ignored) and delete it when the retention period ends.
3. **Restore:** `npm run db:restore -- --from <folder>` restores into the database in
   `MONGODB_URI`, verifies every collection's count and rebuilds the indexes. It refuses
   collections that already hold data unless given `--drop`, which asks for confirmation.
   Images live in Cloudinary and are not part of the database backup.

**Restore drill.** At least once before launch and then every quarter, restore the latest
backup into a separate database (for example `car-dealership-restore-test`), point a
staging deployment at it, check the site and admin, then drop the test database.

## Production readiness checklist (SRS 15.3)

| Item                                                                                                                                                                              | Status                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Confirm the SRS 17.2 decisions: name and domain, market, timezone, contacts, test-drive policy, email provider, rate-limit store, CAPTCHA, analytics, backup tier, administrators | Owner                                                                                          |
| Approve the privacy notice and retention period                                                                                                                                   | Owner                                                                                          |
| Configure and test Atlas, Cloudinary, Auth.js, the rate-limit store, email                                                                                                        | Owner, with real credentials                                                                   |
| Create the first administrator; test logout, session expiry, password change                                                                                                      | Verified in development; repeat in production                                                  |
| Upload real, licensed hero and vehicle images with alt text                                                                                                                       | Owner                                                                                          |
| Verify sitemap, metadata, robots behaviour and social previews                                                                                                                    | Verified locally; repeat on the production URL                                                 |
| Test backup restore; configure monitoring and alerts                                                                                                                              | Restore drill passed locally; Atlas and alerts with the host                                   |
| Run the acceptance suite (SRS 14.1) on staging, including Lighthouse                                                                                                              | E2E suite passes locally (CI runs it on `main`); repeat on staging with representative content |

## Phase 10 verification record

Checked on 7 December 2026 against the seeded development database.

- **Automated tests:** 21 files, 190 tests (unit and integration against a real MongoDB),
  including the eight SRS 14.3 regression scenarios run through the real Route Handlers
  (`tests/integration/regression.test.ts`). The double-click scenario found a race that
  created two records for simultaneous identical submissions; it is fixed with a unique
  submission key.
- **Security:** no injection paths found (every input passes through Zod; ids are
  checked as ObjectIds; search text is escaped; JSON-LD escapes `<`). Unauthenticated and
  cross-origin admin writes are refused (401 and 403); a deactivated account's session
  stops on the next request. The production client bundles contain no server secrets,
  environment reads or server-only libraries.
- **CSP:** every public and admin page loaded in a browser with no policy violations,
  including a Google Maps embed on the contact page.
- **Accessibility:** axe (WCAG 2.1 A and AA) reports no violations on any public or
  admin page after fixing two "label in name" issues (logo link, compare and save buttons).
- **API timing** (production build, 60 requests each): `/api/cars` with and without
  filters, `/api/cars/{slug}` and the slots endpoint all at 21 ms or less at p95, against
  a 500 ms target. The first, uncached request took up to about 1 s.
- **Query plans:** inventory search, keyword search, detail and redirect lookups, featured
  cars, both lead queues, the overlap check, linked leads, admin sign-in and rate-limit
  counters all use indexes; none scans the collection.
- **Backup:** the seeded database was backed up, restored into a new database, and every
  collection compared identical.
- **Lab performance** (throttled mobile, 4× CPU, slow 4G, on a development laptop): layout
  shift 0 on home, inventory and detail; LCP between 0.8 and 5.5 s depending on machine
  load, so these runs are not conclusive. Run Lighthouse on staging; the target is 85 or
  higher on mobile.
- **End-to-end:** the Playwright suite (`npm run test:e2e`, SRS 14.2) covers the public
  journeys on desktop and phone viewports and the admin journeys on desktop, against a
  production build with seed data. It found that the vehicle page's two forms shared
  input ids, so the test-drive form's name and phone fields had no accessible label,
  and that after a settings save every vehicle page answered 500 in production: the page
  read its URL parameters outside a Suspense boundary, which runtime regeneration cannot
  do with Partial Prefetching. It also found that saving an enquiry note straight after a
  status change was refused as a conflict, because the second request still carried the
  version from before the first. All three are fixed.
- **Not covered here:** real Cloudinary uploads, SMTP delivery and Turnstile need real
  credentials.
