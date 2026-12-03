# Anmol Sandesh — Database Migration, Seeding & Rollback Strategy

**Scope:** Safely transitioning `anmolsandesh.org` from Phase 1–4 static/mock datasets (`src/data/*.ts`) to Hostinger MySQL (`drizzle-orm` + `mysql2`), without breaking existing SEO URLs, Admin CMS workflows, or Hostinger builds.

---

## 1. Migration Objectives & Invariants (Task 9)

1. **Zero SEO Link Breakage:** Preserve every existing `articles.slug`, `categories.slug`, and `epaper_editions.publication_date` so `/news/[slug]`, `/category/[slug]`, `/epaper/[date]`, and `sitemap.xml` URLs never 404 or change canonical paths.
2. **Sample vs Production Separation:** Demo news (`isSample: true` in `src/data/mock-news.ts`), demo E-Paper editions (`isSample: true` in `src/data/epaper-editions.ts`), and demo users (`isDemo: true` in `src/data/admin-mock.ts`) must **never** masquerade as real published news in production.
3. **Zero Hardcoded Credentials:** Production admin accounts are bootstrapped exclusively via interactive CLI or ephemeral `BOOTSTRAP_TOKEN` setup—never seeded from mock emails/passwords.
4. **Build-Safe Async Transition:** Next.js 16 builds on Hostinger (`npm run build` with `cacheComponents: true`) must succeed even if database tables are empty or CI runs without a live DB connection.

---

## 2. Schema Migration Workflow (`drizzle-kit` SQL Migrations)

### 2.1 Why SQL-First Migrations
- Schema defined in TypeScript (`src/db/schema/*.ts`) compiles to deterministic, git-tracked SQL files in `drizzle/0000_*.sql`.
- Reviewed in PRs before execution against staging/production MySQL.
- Does **not** require `CREATE DATABASE` shadow-DB privileges (safe on Hostinger single-database MySQL users).

### 2.2 Backward-Compatible ("Expand -> Migrate -> Contract") Rule
To support rollback without downtime:
1. **Expand:** Add new tables/columns (`NULL`-able or with defaults) first.
2. **Migrate:** Run idempotent backfill scripts inside bounded transactions.
3. **Deploy App:** Roll out application code reading/writing the new columns.
4. **Contract (Later):** Drop deprecated columns/flags only after 7+ days of verified stability.

---

## 3. Idempotent Seeding Strategy (Two Strict Tiers)

Seeding is divided into **System Baseline Seed** (always required in production) and **Sample Demo Seed** (staging/development only, or explicitly toggled out before launch):

### Tier A — System Baseline Seed (Mandatory for Production)
Safe to re-run infinitely via `INSERT ... ON DUPLICATE KEY UPDATE`:
1. **`roles` (7 rows):** Keyed by `roles.slug` (`super_admin`, `administrator`, `editor`, `sub_editor`, `reporter`, `content_writer`, `epaper_manager`).
2. **`permissions` (20 rows) & `role_permissions`:** Seeded directly from `ROLE_PERMISSIONS` in `src/lib/admin/permissions.ts` so DB authorization mirrors code constants verbatim.
3. **`categories` & `subcategories` (`PRIMARY_CATEGORIES` & `MP_DISTRICTS`):** Keyed by `categories.slug` and `(category_id, subcategories.slug)` from `src/data/categories.ts`, setting `is_sample = 0` because these are real portal navigation categories.
4. **`advertisement_slots` & initial `site_settings` (`setting_key = 'site_general'`):** Baseline non-sensitive site defaults (name, tagline).
5. **Initial Super Admin Bootstrap (Separate One-Time CLI):** Never inside idempotent sample seeders. Checks `SELECT COUNT(*) FROM users WHERE ...` and requires strong interactive/env bootstrap secret before inserting first `super_admin`.

### Tier B — Sample Content Seed (Isolated, Optional, Removable)
Migrates `SAMPLE_ARTICLES`, `SAMPLE_BREAKING_NEWS`, and `SAMPLE_EPAPER_EDITIONS` cleanly for local/staging QA without corrupting production journalism:
1. **`is_sample = 1` Marker:** Every imported mock article, E-Paper edition, breaking item, and mock media entry sets `is_sample = 1` (and `source_type = 'sample'` for mock news).
2. **Duplicate Prevention:**
   - Articles keyed idempotently by `articles.slug`.
   - E-Paper editions keyed idempotently by `(epaper_editions.publication_date, epaper_editions.city_edition)`.
   - E-Paper pages preserve exact `page_number` (`1..N`) and `(edition_id, page_number)` uniqueness (`uq_epaper_page_order`).
   - Media assets keyed by deterministic `storage_key` matching existing `/images/...` and `/epaper/...` sample paths.
3. **One-Command Production Purge:**
   Before switching DNS/launching live newsroom reporting, run verification + purge command to retire sample rows cleanly:
   ```sql
   UPDATE articles SET workflow_status = 'archived', deleted_at = NOW() WHERE is_sample = 1;
   UPDATE epaper_editions SET status = 'archived', deleted_at = NOW() WHERE is_sample = 1;
   UPDATE breaking_news SET is_active = 0, deleted_at = NOW() WHERE is_sample = 1;
   ```
   Public queries also enforce `AND is_sample = 0` whenever `process.env.INCLUDE_SAMPLE_CONTENT !== 'true'` (default `false` in production).

---

## 4. Service Layer Migration Sequence (Mock -> MySQL)

Converting `src/lib/news-service.ts`, `src/lib/epaper-service.ts`, and `src/app/sitemap.ts` safely:

1. **Maintain DTO Parity:** MySQL repository queries map joined rows back into exact `NewsArticle` and `EPaperEdition` shapes (`src/types/news.ts`) so UI components (`NewsCard`, `PaginatedArticleGrid`, `EPaperReader`, `ArticleActions`) need **zero visual rewrites**.
2. **Preserve Timestamps & Dates:** Import `publishedAt` and `createdAt` strings verbatim as UTC `DATETIME(3)`, formatting `+05:30` only for display labels. Never overwrite historical `published_at` timestamps with `NOW()` during migration!
3. **Async Rollout Order:**
   - Update `news-service.ts` and `epaper-service.ts` functions to `async` with Drizzle MySQL queries + Next.js `"use cache"` / `cacheTag`.
   - Update all Server Components (`src/app/(public)/**/*.tsx` and `src/app/sitemap.ts`) to `await` service calls inside `<Suspense>` boundaries compliant with `cacheComponents: true`.
   - Keep `mock` fallback active **only** if `NODE_ENV !== 'production' && !process.env.DATABASE_URL`, failing loudly in production if DB config is missing.
4. **Replace Client `AdminProvider` Mock State:** Swap initial client arrays in `src/lib/admin/admin-context.tsx` with authenticated `fetch('/api/...')` calls backed by session auth (`docs/Authentication.md`).

---

## 5. Pre-Migration Backup & Rollback Runbook

### 5.1 Pre-Deployment Backup Checklist
1. Export full logical MySQL backup before running any migration or seed:
   ```bash
   mysqldump --single-transaction --routines --triggers --default-character-set=utf8mb4 \
     -h "$DB_HOST" -u "$DB_USER" -p "$DB_NAME" > "backup_$(date +%Y%m%d_%H%M%S).sql"
   ```
2. Verify backup file integrity (`gzip -t` / row count check on `articles`, `epaper_editions`, `users`).
3. Snapshot `<MEDIA_STORAGE_ROOT>` prior to bulk media path migrations.

### 5.2 Failure & Rollback Scenarios

| Failure Scenario | Detection | Immediate Rollback Action |
|---|---|---|
| **Schema Migration Fails Mid-Way** | Non-zero exit from migration runner | Restore `backup_*.sql` snapshot to target DB; keep previous application release active |
| **Seed Creates Missing/Out-of-Order E-Paper Pages** | Validation script finds gap in `1..N` or wrong `page_count` | Roll back transaction (`ROLLBACK`), purge affected `is_sample = 1` batch, fix script, re-run |
| **App Release Breaks Public/Admin Route After Migration** | Smoke checks (`/`, `/epaper`, `/admin/login`, `/api/health`) fail | Revert Git/Hostinger Node release tag to prior green build; additive `Expand` schema remains backward-compatible! |
| **Accidental Sample Data Visible in Production** | `is_sample = 1` visible on homepage | Toggle `INCLUDE_SAMPLE_CONTENT=false`, flush Next.js cache tags (`articles`, `epaper`, `breaking-news`), archive sample rows |

### 5.3 Post-Migration Verification Script Checklist
- Verify `roles` count = `7`, `permissions` count = `20`.
- Verify zero orphaned `articles.primary_category_id` or `epaper_pages.edition_id`.
- Verify `epaper_pages` contiguous `1..page_count` invariant per edition.
- Verify public endpoints never leak `draft`, `rejected`, `editorial_comments`, or `users.password_hash`.


---

## 6. Phase 6A Migration Tooling & Execution Commands

### 6.1 Generated Migration Artifacts
- Drizzle Kit configuration: [drizzle.config.ts](file:///d:/AnmolSandesh-main/drizzle.config.ts) (`dialect: "mysql"`, `schema: "./src/db/schema/index.ts"`, `out: "./drizzle"`).
- Initial & additive SQL migrations:
  - `drizzle/0000_handy_rachel_grey.sql` (33 tables, non-destructive `CREATE TABLE`, `ALTER TABLE ... ADD CONSTRAINT FOREIGN KEY`, and composite/unique indexes).
  - `drizzle/0001_warm_baron_zemo.sql` (`ALTER TABLE categories ADD image_url`).
  - `drizzle/0002_clumsy_meteorite.sql` (`ALTER TABLE users ADD google_sub`, `email_verified_at`, `uq_users_google_sub`).
- Safe CLI runners:
  - `npm run db:generate` -> runs `drizzle-kit generate` after editing files under `src/db/schema/`.
  - `npm run db:migrate` -> executes `src/db/migrate.ts` against local `DATABASE_URL` (blocks in `NODE_ENV=production` unless `ALLOW_PRODUCTION_MIGRATION=YES_APPLY_TO_PROD` is explicitly passed after backup).
  - `npm run db:seed` -> executes `src/db/seed.ts` (Tier A reference data always idempotent via deterministic UUIDs + `ON DUPLICATE KEY UPDATE`; Tier B `is_sample = true` data strictly skipped in `NODE_ENV=production` or when `SEED_SAMPLE_DATA=false`).
  - `npm run db:health` -> runs `src/db/health-cli.ts` (`SELECT 1` without printing credentials).

### 6.2 Production Migration Procedure (Hostinger MySQL)
1. **Never** run migrations directly against production during feature development.
2. When promoting a tested release to Hostinger:
   - Take an immediate `mysqldump` snapshot via Hostinger hPanel / SSH.
   - Review every pending `drizzle/*.sql` file in Git for zero unintended destructive DDL.
   - Verify `DATABASE_URL` and `SEED_SAMPLE_DATA="false"` / `INCLUDE_SAMPLE_CONTENT="false"` in Hostinger environment config.
   - Run `NODE_ENV=production ALLOW_PRODUCTION_MIGRATION=YES_APPLY_TO_PROD npm run db:migrate`.
   - Run Tier A reference seed safely (`NODE_ENV=production SEED_SAMPLE_DATA=false npm run db:seed`) to upsert `roles`, `permissions`, `categories`, and baseline `site_settings` without inserting demo users or sample stories.


---

## 7. Manual Windows Local MySQL Setup Checklist (Before Running Migrations)

When preparing a local Windows workstation that does not yet have MySQL/MariaDB installed:
1. **Install MySQL 8 or MariaDB LTS** (e.g. `winget install Oracle.MySQL` or `winget install MariaDB.Server`), start the local service, and confirm port `127.0.0.1:3306` is listening.
2. **Create Development Database & Least-Privilege User:**
   ```sql
   CREATE DATABASE anmol_sandesh_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'anmol_dev'@'127.0.0.1' IDENTIFIED BY '<strong_local_password>';
   GRANT ALL PRIVILEGES ON anmol_sandesh_dev.* TO 'anmol_dev'@'127.0.0.1';
   FLUSH PRIVILEGES;
   ```
3. **Create `.env.local` from `.env.example`:**
   - Set `DATABASE_URL`, `DATA_SOURCE_MODE="mysql"`, `APP_ORIGIN="http://localhost:3000"`, `MEDIA_STORAGE_ROOT="D:/AnmolSandesh-local-media"`.
4. **Run Migration, Seed, Health & Admin Bootstrap:**
   ```bash
   npm run db:health
   npm run db:migrate
   npm run db:seed
   set BOOTSTRAP_CONFIRM=CREATE_INITIAL_SUPER_ADMIN
   npm run db:bootstrap-admin
   ```
   Clear `BOOTSTRAP_CONFIRM` / password env vars immediately afterward.
