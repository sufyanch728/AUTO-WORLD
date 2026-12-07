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

| Script                 | What it does                                         |
| ---------------------- | ---------------------------------------------------- |
| `npm run dev`          | Development server                                   |
| `npm run build`        | Production build                                     |
| `npm run lint`         | ESLint (Next.js + TypeScript rules, Prettier-safe)   |
| `npm run typecheck`    | Route type generation, then `tsc --noEmit`           |
| `npm run format`       | Prettier write (with Tailwind class sorting)         |
| `npm run format:check` | Prettier check (used in CI)                          |
| `npm test`             | Vitest unit and integration tests (in-memory Mongo)  |
| `npm run seed`         | Demo cars, settings and leads (`-- --reset` to redo) |
| `npm run db:indexes`   | Create the indexes declared in the models (SRS 8.6)  |
| `npm run check`        | Lint, typecheck, format check and tests together     |

## Project layout (SRS 9.3)

```
src/
  app/            routes: (public), admin, api
  components/     layout, home, cars, forms, admin, ui
  config/         constants (limits, enums, status transitions) and settings defaults
  lib/            env, db, auth, cloudinary, rate limit, email, utilities
  models/         Mongoose schemas and indexes
  services/       business logic              (Phase 5+)
  validations/    Zod schemas (single source of truth for input and settings)
  types/          shared types (API response contract)
scripts/          seed, db:indexes; create-admin, deactivate-admin (Phase 7)
tests/            unit, integration, e2e
```

## Delivery phases (SRS 16)

1. **Project foundation - done**
2. **Design system and shell - done**
3. **Data layer and seed - done**
4. Public homepage
5. Inventory and vehicle detail
6. Comparison, favourites and lead forms
7. Admin authentication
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

## Environment

See `.env.example` and SRS section 9.5. `src/lib/env.ts` validates server variables the
first time they are used and reports missing names without printing values.
