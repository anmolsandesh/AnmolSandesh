# Anmol Sandesh — Production Environment Provisioning & Verification Report (`anmolsandesh.org`)

- **Report Date:** `2026-12-04T13:26 IST` (`2026-12-04T07:56Z`)
- **Target Production Website:** `https://anmolsandesh.org` (`u812583413`, Order `1008682419` — `hostinger_business_v3`)
- **Authorized Admin Email:** `digital.anmolsandesh@gmail.com`
- **Overall Provisioning Verdict:** **`PARTIAL PASS / OWNER GOOGLE CLOUD CONSOLE ACTION REQUIRED BEFORE DEPLOYMENT`**

---

## 1. Task Status Summary (`PASS` / `BLOCKED` / `NOT RUN`)

| Deliverable / Provisioning Task | Classification | Verified Evidence |
| :--- | :---: | :--- |
| 1. Production MySQL DB Created & Verified | **PASS** | `u812583413_anmol_prd` (user `u812583413_anmol_prd`, `srv2204.hstgr.io:3306`, assigned to `anmolsandesh.org`) created at `2026-12-04T07:55:14Z`; password generated on Hostinger and masked (`********`). `u812583413_anmol_stg` untouched. |
| 2. Production Google OAuth Client Setup | **BLOCKED (Owner Manual Action)** | `gcloud auth list` is authenticated only to `breakingnewswala.com@gmail.com` (`project: ai-news-maker-app`), not `digital.anmolsandesh@gmail.com`, and Google Cloud Console Web OAuth client creation requires account-owner console authentication. `GOOGLE_REDIRECT_URI` and `ADMIN_ALLOWED_EMAIL` are saved; `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` await owner console creation. |
| 3. Production Environment Variables Configured | **PASS (Base + DB Ready; OAuth Client ID/Secret Pending)** | `18` variables verified on `anmolsandesh.org` via `hosting_nodejs_list-environment-variables` (`12` app/auth/storage/health keys + `6` platform-injected DB keys; values masked). AI & Cron keys remain intentionally omitted/disabled. |
| 4. Production Migration SQL Helper Created & Validated | **PASS (Static Validation)** / **NOT RUN (Live DB Import)** | [`drizzle/production/0000_0003_anmol_prd_mariadb_init.sql`](../../drizzle/production/0000_0003_anmol_prd_mariadb_init.sql) (`83,861` bytes) generated & validated: `40` tables, `80` FKs (`<= 62` chars), `37` secondary indexes, `22` unique constraints, `4` `__drizzle_migrations` rows (`0` breakpoints, `0` destructive DDL). Not executed yet per safety rules. |
| 5. Staging, Live Website & DNS Untouched Confirmation | **PASS** | `u812583413_anmol_stg` (`6 MB`), `staging.anmolsandesh.org` (`/` -> `200`), DNS (`6` records), Hostinger cron (`[]`), `anmolsandesh.org` live build (`01a23b3a`, `/` -> `200`, `/news` -> `404`), original `drizzle/0000`–`0003`, and `src/` remain completely unchanged. |

---

## 2. Task 1 Details — Production MySQL Database (`u812583413_anmol_prd`)

### Verified Connection & Isolation Details
- **Database Name:** `u812583413_anmol_prd`
- **Database User:** `u812583413_anmol_prd`
- **Password:** Platform-generated CSPRNG password set by `hosting_databases_setup-website` (never returned in API output, never stored in Git/reports, and masked as `********` in Hostinger environment variables)
- **External MySQL Host / Port:** `srv2204.hstgr.io` / `3306` (`localhost:3306` inside Hostinger Node.js container)
- **Assigned Domain:** `anmolsandesh.org`
- **Created At:** `2026-12-04T07:55:14Z` (`1 MB` / `3072 MB` quota)
- **Remote MySQL Access (`hosting_databases_list-remote-connections`):** `[]` (closed externally)
- **User Database Privileges (Scoped exclusively to `u812583413_anmol_prd`):** `Alter`, `Alter routine`, `Create`, `Create routine`, `Create temporary tables`, `Create view`, `Delete`, `Drop`, `Event`, `Execute`, `Index`, `Insert`, `Lock tables`, `References`, `Select`, `Show view`, `Trigger`, `Update`. *(Note: Hostinger MCP does not expose a granular SQL `GRANT`/`REVOKE` editor; privileges are already isolated solely to `u812583413_anmol_prd` rather than global `*.*` or `u812583413_anmol_stg`.)*
- **Staging DB Verification:** `hosting_databases_list` confirms `u812583413_anmol_stg` (`staging.anmolsandesh.org`, created `2026-12-03T15:18:25Z`, `6 MB`) remains isolated and unchanged.

---

## 3. Task 2 Details — Production Google OAuth Status (`BLOCKED`)

### Existing OAuth Implementation Audit
- `src/lib/auth/google.ts` (`getGoogleOAuthConfig()`) requires `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, HTTPS `GOOGLE_REDIRECT_URI`, and `ADMIN_ALLOWED_EMAIL`, failing closed (`oauth_not_configured`) whenever `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` is missing.
- `src/lib/auth/handlers.ts` (`handleGoogleAuthStart`, `handleGoogleAuthCallback`) binds signed PKCE + `state` + `nonce` cookies (`OAUTH_STATE_SECRET`), verifies Google RS256 JWKS tokens, requires `email_verified === true`, and matches against `ADMIN_ALLOWED_EMAIL` plus a pre-bootstrapped active user in MySQL `users`.
- Staging (`staging.anmolsandesh.org`) continues to use its own staging OAuth credentials and `https://staging.anmolsandesh.org/api/auth/google/callback`; zero staging OAuth secrets were read or copied.

### Blocker & Exact Owner Action Required in Google Cloud Console
`gcloud auth list` confirmed this environment is signed in only as `breakingnewswala.com@gmail.com` (`project: ai-news-maker-app`), and creating a standard OAuth 2.0 Web Client requires interactive Google Cloud Console authentication by the project owner:

1. Sign in to **Google Cloud Console** as the owner managing Anmol Sandesh (`digital.anmolsandesh@gmail.com` or project admin) and select the Anmol Sandesh Google Cloud project.
2. Go to **APIs & Services -> Credentials -> Create Credentials -> OAuth client ID**.
3. Choose **Application type:** `Web application`, **Name:** `Anmol Sandesh Production`.
4. Under **Authorized JavaScript origins**, add:
   - `https://anmolsandesh.org`
5. Under **Authorized redirect URIs**, add:
   - `https://anmolsandesh.org/api/auth/google/callback`
6. Click **Create** and copy the new **Client ID** and **Client Secret**.
7. Open **Hostinger hPanel -> Websites -> `anmolsandesh.org` -> Node.js -> Environment Variables** and add **in the hPanel UI only** (do **not** overwrite existing `DATABASE_URL` / `DB_*`):
   - `GOOGLE_CLIENT_ID` = `<NEW_PROD_CLIENT_ID>`
   - `GOOGLE_CLIENT_SECRET` = `<NEW_PROD_CLIENT_SECRET>`

---

## 4. Task 3 Details — Production Environment Variables & Media Storage

Verified via `hosting_nodejs_list-environment-variables` (`anmolsandesh.org`): **18 variables** are now saved on Hostinger production (`[]` staging secrets reused):

| Group | Configured Variable Keys (Values Masked `********` on Hostinger) | Purpose & Isolation Check |
| :--- | :--- | :--- |
| App & SEO | `APP_ENV` (`production`), `SITE_NOINDEX` (`false`), `APP_ORIGIN` (`https://anmolsandesh.org`) | Canonical origin, CSRF check, production `robots.txt` rules (`/admin/` & `/api/` still disallowed; `/admin/*` still `X-Robots-Tag: noindex, nofollow, noarchive`) |
| Database | `DATA_SOURCE_MODE` (`mysql`), `DB_POOL_LIMIT` (`10`), `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DATABASE_URL` | Isolated `u812583413_anmol_prd` connection injected by Hostinger (`srv2204.hstgr.io:3306`) |
| Sample Data Guard | `INCLUDE_SAMPLE_CONTENT` (`false`), `SEED_SAMPLE_DATA` (`false`) | Prevents mock/sample articles & editions from appearing on production |
| Auth & Health | `GOOGLE_REDIRECT_URI` (`https://anmolsandesh.org/api/auth/google/callback`), `ADMIN_ALLOWED_EMAIL` (`digital.anmolsandesh@gmail.com`), `OAUTH_STATE_SECRET` (`32-byte CSPRNG`), `HEALTH_CHECK_TOKEN` (`32-byte CSPRNG`) | Separate HMAC state cookie key and `/api/health/db` `x-health-token` guard; pending `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` from owner |
| Media Storage | `MEDIA_STORAGE_ROOT` (`/home/u812583413/domains/anmolsandesh.org/media-storage`) | Dedicated folder outside `public_html` & `hbuilds/` (`createLocalDiskStorageProvider` runs `fs.mkdir(..., { recursive: true })` on upload under user `u812583413`; `/uploads/[...key]` enforces confinement, magic bytes, and SVG `403`) |
| AI & Cron (Disabled) | **Intentionally omitted:** `AI_PROVIDER`, `AI_MODEL`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `CUSTOM_AI_API_KEY`, `NEWSROOM_CRON_SECRET` | AI generation and `POST /api/internal/newsroom/tick` (`503 CRON_NOT_CONFIGURED`) remain disabled in production |

*(Note: Verify in Hostinger hPanel File Manager or SSH that `/home/u812583413/domains/anmolsandesh.org/` permits `u812583413` to create/write `media-storage` before testing media uploads after launch, as Hostinger MCP file listing cannot traverse `..` above `public_html`.)*

---

## 5. Task 4 Details — Unified Production Migration SQL Helper (`0000`–`0003`)

Generated **[`drizzle/production/0000_0003_anmol_prd_mariadb_init.sql`](../../drizzle/production/0000_0003_anmol_prd_mariadb_init.sql)** (`83,861` bytes) from original migrations `0000`–`0003` (originals left completely untouched):

### Verified Schema Counts & Static Audit
- **Total Application Tables:** **`40`** (`33` core CMS/Auth/Media/E-Paper/Admin tables from `0000` + `7` Phase 8 Newsroom tables from `0003`)
- **Total Foreign Keys:** **`80`** (`62` from `0000` + `18` from `0003`), all `KEY_COLUMN_USAGE`-guarded:
  - Fixed MariaDB `#1059` (`> 64`-char) constraint names from `0003`:
    - `ai_generation_results_imported_article_id_imported_articles_id_fk` (65) -> `fk_agr_imported_article` (**23**)
    - `imported_article_duplicates_imported_article_id_imported_articles_id_fk` (71) -> `fk_iad_imported_article` (**23**)
    - `imported_article_duplicates_matched_imported_article_id_imported_articles_id_fk` (79) -> `fk_iad_matched_imported` (**23**)
    - `imported_article_duplicates_matched_cms_article_id_articles_id_fk` (65) -> `fk_iad_matched_cms` (**18**)
- **Total Secondary Indexes:** **`37`** (`26` from `0000` + `11` from `0003`)
- **Total Explicit `uq_*` Unique Constraints:** **`22`** (`18` from `0000` + `3` from `0003` + `uq_users_google_sub` from `0002`)
- **`0001` & `0002` Alterations:** `categories.image_url` (`0001`), `users.google_sub`, `users.email_verified_at`, `uq_users_google_sub` (`0002`)
- **Drizzle Migration History Records (`__drizzle_migrations`):** **`4`** exact SHA-256 digests and `when` timestamps matching `drizzle/meta/_journal.json`:
  - `0000_handy_rachel_grey`: `451885b5b28d6a6f37348871cfb5c2e35e0fc5f4326018d60b382bacaa6fab52` (`1796303659564`)
  - `0001_warm_baron_zemo`: `5d369f592c1f4564c74a50937e9ec418b60a5d4fdb373559b4847fb2e3d32350` (`1796305437293`)
  - `0002_clumsy_meteorite`: `56d778f80e74d620b461289805fa31338d49f78bde3985f335c8d8ae1f722f84` (`1796310121475`)
  - `0003_robust_black_bird`: `1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464` (`1796330081879`)
- **Static Checks:** `maxBacktickIdLen: 62`, `over64: []`, `singleQuotedOver64: []`, `hasBp: false`, `hasDestructive: false`, `121` balanced `PREPARE`/`EXECUTE`/`DEALLOCATE PREPARE` guards, `parensBalanced: true`, `quotesEven: true`. Zero sample data, users, sessions, or secrets included.

### Pre-Import Check (Run First on `u812583413_anmol_prd` Only)
```sql
SELECT DATABASE() AS active_db, COUNT(*) AS existing_tables
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE();
-- Required before import: active_db = 'u812583413_anmol_prd' AND existing_tables = 0
```

### Post-Import Verification Queries (Run After Importing `0000_0003_anmol_prd_mariadb_init.sql`)
```sql
SELECT
  DATABASE() AS active_db,
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> '__drizzle_migrations') AS app_table_count,
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk_count,
  (SELECT COUNT(DISTINCT CONCAT(TABLE_NAME, '.', INDEX_NAME)) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 1 AND INDEX_NAME LIKE 'idx_%') AS secondary_idx_count,
  (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 0 AND INDEX_NAME LIKE 'uq_%') AS unique_constraint_count,
  (SELECT COUNT(*) FROM `__drizzle_migrations`) AS drizzle_migration_rows;
-- Expected: app_table_count=40, fk_count=80, secondary_idx_count=37, unique_constraint_count=22, drizzle_migration_rows=4

SELECT `id`, `hash`, `created_at` FROM `__drizzle_migrations` ORDER BY `created_at` ASC;
```

### Rollback / Recovery Guidance
1. **Before Any Import (Pre-Launch Backup):** Because `u812583413_anmol_prd` starts empty (`existing_tables = 0`), export an initial empty/post-DDL `.sql` backup in phpMyAdmin immediately after schema import, and again after `db:seed` + `db:bootstrap-admin`.
2. **Idempotent Retry After Partial Import Error:** `0000_0003_anmol_prd_mariadb_init.sql` uses `CREATE TABLE IF NOT EXISTS` plus `information_schema` guards on all `0001`/`0002` columns, `80` FKs, `37` secondary indexes, and `__drizzle_migrations` rows — fix any transient error and re-run safely without dropping data.
3. **Full Clean Reset (Only Before Production Data Exists):** If schema initialization on a brand-new, unused `u812583413_anmol_prd` needs to be restarted before launch, restore the empty baseline `.sql` export via phpMyAdmin (never on `u812583413_anmol_stg`, and never after live editorial data exists).

---

## 6. Confirmation of Protected Systems & Guardrails

- **Staging (`staging.anmolsandesh.org` / `u812583413_anmol_stg`):** Confirmed untouched (`u812583413_anmol_stg` `6 MB`, `https://staging.anmolsandesh.org/` -> `200`, staging cron/env/OAuth unchanged).
- **Production Website (`https://anmolsandesh.org`):** Confirmed still on pre-CMS build `01a23b3a-bf7e-72ac-b6c3-cf893d353922` (`/` -> `200`, `/news` -> `404`); full CMS was **not** deployed or exposed.
- **DNS & Cron:** `dns_records_list` (`6` records) and `hosting_cron-jobs_list` (`[]`) confirmed unchanged.
- **Repository & Secrets:** `drizzle/0000`–`0003`, `drizzle/meta/`, and `src/` untouched; zero secrets or passwords exposed or committed to Git.
