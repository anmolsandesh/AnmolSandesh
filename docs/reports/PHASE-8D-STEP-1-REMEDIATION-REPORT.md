# Phase 8D — Step 1 Remediation Report: Staging Database Migration & Gemini AI Configuration

**Project:** Anmol Sandesh Digital  
**Staging URL:** `https://staging.anmolsandesh.org`  
**Target Database:** `u812583413_anmol_stg` (`srv2204.hstgr.io:3306`)  
**Approved Commit:** `cacd330d01638138bf9ce496835ea18fdc879929` (`main`)  
**Report Date:** 2026-12-04  

---

## Summary Classification (`PASS` / `BLOCKED` / `NOT RUN`)

| Remediation Item | Classification | Summary |
| :--- | :--- | :--- |
| Pre-Migration SQL & Runner Inspection (`0000`–`0003`, `migrate.ts`) | **PASS** | Additive DDL verified (`7` tables, `18` FKs, `11` indexes; zero `DROP`/`TRUNCATE`). |
| 1. Staging Database Backup (`u812583413_anmol_stg`) | **BLOCKED** | No Hostinger SSH/SQL/backup API tool available; `DATABASE_URL` masked; remote MySQL access `[]`. |
| 2. Migration `0003_robust_black_bird.sql` Execution | **BLOCKED** | Safely withheld because a restorable DB backup and SQL session are unavailable from this environment. |
| 3. Seven-Table Live Staging Verification | **BLOCKED** | Requires owner SQL/phpMyAdmin inspection on `u812583413_anmol_stg`. |
| 4. Gemini AI Provider Configuration | **BLOCKED** | `AI_PROVIDER`, `AI_MODEL`, and `GEMINI_API_KEY` are missing on `staging.anmolsandesh.org`. |
| 5. Actual Live AI Generation E2E | **NOT RUN** | Requires Staging DB Migration `0003` + `GEMINI_API_KEY`. |
| 6. Local Lint, Typecheck, Newsroom Tests & Build | **PASS** | `lint` (0), `tsc --noEmit` (0), `test:newsroom` (12/12), `npm run build` (90/90 routes). |

---

## 1. Database Backup Status (`BLOCKED`)
- `hosting_databases_list` confirmed `u812583413_anmol_stg` exists on `srv2204.hstgr.io:3306` (`5 MB` used / `3072 MB` quota), assigned to `staging.anmolsandesh.org`.
- `hosting_databases_list-remote-connections` returned `[]` (no remote MySQL host allowed).
- `hosting_nodejs_list-environment-variables` masks `DATABASE_URL` as `********`, and Hostinger MCP provides no SQL execution, SSH, or on-demand `.sql` backup download tool.
- Per safety rules, `DATABASE_URL` was not guessed, database credentials were not modified, and migration was **not** executed without a verified backup.

---

## 2. Migration `0003` Status (`PASS` Audit / `BLOCKED` Execution)
- Inspected `drizzle/0000_handy_rachel_grey.sql`, `drizzle/0001_warm_baron_zemo.sql`, `drizzle/0002_clumsy_meteorite.sql`, `drizzle/0003_robust_black_bird.sql`, `drizzle/meta/_journal.json`, and `src/db/migrate.ts`:
  - `drizzle/meta/_journal.json` lists migrations `0` → `1` → `2` → `3` in valid chronological order.
  - `drizzle/0003_robust_black_bird.sql` (`174` lines) contains purely additive `CREATE TABLE`, `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY`, and `CREATE INDEX` statements with zero destructive DDL.
  - `src/db/migrate.ts` runs `drizzle-orm/mysql2/migrator` idempotently using `__drizzle_migrations` and blocks unintentional `NODE_ENV=production` execution.
- Live execution status on `u812583413_anmol_stg`: **BLOCKED** pending manual backup and phpMyAdmin/SSH execution by the owner.

---

## 3. Seven-Table Verification (`PASS` DDL / `BLOCKED` Live DB)
Verified in `drizzle/0003_robust_black_bird.sql`:
1. `rss_sources` (PK `id`, unique `uq_rss_sources_feed_url`, index `idx_rss_sources_active_poll`, FK `created_by -> users.id`)
2. `rss_fetch_runs` (PK `id`, index `idx_rss_fetch_runs_source_status`, FKs `source_id -> rss_sources.id`, `triggered_by -> users.id`)
3. `imported_articles` (PK `id`, unique `uq_imported_source_urlhash`, indexes `idx_imported_urlhash`, `idx_imported_status_created`, `idx_imported_guid`, FKs `source_id`, `fetch_run_id`, `excluded_by`)
4. `imported_article_duplicates` (PK `id`, index `idx_dup_imported_article`, FKs `imported_article_id`, `matched_imported_article_id`, `matched_cms_article_id -> articles.id`, `reviewed_by`)
5. `ai_provider_configs` (PK `id`, index `idx_ai_provider_active`, FK `updated_by -> users.id`)
6. `ai_generation_jobs` (PK `id`, unique `uq_ai_job_idempotency`, indexes `idx_ai_job_status_retry`, `idx_ai_job_article`, FKs `imported_article_id`, `target_category_id -> categories.id`, `requested_by`)
7. `ai_generation_results` (PK `id`, indexes `idx_ai_results_status`, `idx_ai_results_imported`, FKs `job_id`, `imported_article_id`, `cms_article_id -> articles.id`, `reviewed_by`)

Live `SHOW TABLES` / `SHOW INDEX` verification on `u812583413_anmol_stg` remains **BLOCKED** pending phpMyAdmin/SSH access.

---

## 4. Gemini AI Configuration Status (`BLOCKED`)
- Inspected `src/lib/newsroom/ai-generator.ts`: expects server-side env vars `AI_PROVIDER` (default/selected `gemini`), `AI_MODEL` (`gemini-2.5-flash`), and `GEMINI_API_KEY`.
- `hosting_nodejs_list-environment-variables` (`staging.anmolsandesh.org`, `u812583413`) returned:
  - Present: `APP_ENV`, `SITE_NOINDEX`, `DATA_SOURCE_MODE`, `DATABASE_URL`, `DB_POOL_LIMIT`, `APP_ORIGIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `ADMIN_ALLOWED_EMAIL`, `INCLUDE_SAMPLE_CONTENT`, `SEED_SAMPLE_DATA`, `MEDIA_STORAGE_ROOT`, `HEALTH_CHECK_TOKEN`.
  - **Missing:** `AI_PROVIDER`, `AI_MODEL`, `GEMINI_API_KEY`.
- `hosting_nodejs_replace-environment-variables` replaces **all** variables (and existing secret values are masked), so updating via MCP without full secrets would erase existing staging secrets. Owner configuration via Hostinger hPanel UI is required.

---

## 5. Actual AI Generation Result (`NOT RUN`)
- **Status:** **NOT RUN** (not simulated).
- Blocked until Migration `0003` is applied on `u812583413_anmol_stg` and `GEMINI_API_KEY` + `AI_PROVIDER=gemini` + `AI_MODEL=gemini-2.5-flash` are saved and active on `staging.anmolsandesh.org`.

---

## 6. Tests & Build Results (`PASS`)
Executed cleanly on `D:/AnmolSandesh-main`:
- `npm run lint`: **PASS** (`0` errors, `0` warnings)
- `npx tsc --noEmit`: **PASS** (`0` errors)
- `npm run test:newsroom`: **PASS** (`12/12` tests passed — RSS 2.0, Atom, malformed feeds, URL normalization, discovery, duplicate detection, extraction fallback, SSRF guards, prompt injection & 13-field validation, fail-closed AI key/HTTP errors, scheduler backoff/cron auth, 7-role RBAC)
- `npm run build`: **PASS** (`90/90` routes compiled cleanly with Next.js `16.5.0` Turbopack)

---

## 7. Remaining Owner Actions (Staging Only)

### Step A — Manual phpMyAdmin Backup & Migration `0003` (`u812583413_anmol_stg`)
1. Open **Hostinger hPanel → Databases → Management → Enter phpMyAdmin** for `u812583413_anmol_stg`.
2. **Create Restorable Backup:** Select database `u812583413_anmol_stg` → **Export → Export method: Quick → Format: SQL → Export**, verify the downloaded `.sql` file is non-empty.
3. **Check Existing Migration State:** Run in **SQL** tab:
   ```sql
   SELECT * FROM `__drizzle_migrations` ORDER BY `created_at` DESC;
   SHOW TABLES LIKE '%rss_%';
   SHOW TABLES LIKE '%imported_%';
   SHOW TABLES LIKE '%ai_%';
   ```
4. **Apply Migration `0003` Only If Tables Are Missing:**
   - If the 7 newsroom tables do **not** exist yet, go to **Import** (or paste into **SQL**) and run `drizzle/0003_robust_black_bird.sql` once. *(If using `npm run db:migrate` over SSH instead, Drizzle updates `__drizzle_migrations` automatically; if importing manually via phpMyAdmin, record the entry or re-verify tables afterward.)*
5. **Post-Migration Verification SQL:**
   ```sql
   SHOW TABLES WHERE Tables_in_u812583413_anmol_stg IN (
     'rss_sources','rss_fetch_runs','imported_articles',
     'imported_article_duplicates','ai_provider_configs',
     'ai_generation_jobs','ai_generation_results'
   );
   ```

### Step B — Configure Gemini AI on Staging (`staging.anmolsandesh.org`)
1. Open **Hostinger hPanel → Websites → `staging.anmolsandesh.org` → Node.js / Environment Variables**.
2. Add (keeping all existing variables untouched):
   - `AI_PROVIDER` = `gemini`
   - `AI_MODEL` = `gemini-2.5-flash`
   - `GEMINI_API_KEY` = `<your-secret-gemini-api-key>`
3. Click **Save** and **Restart** the staging Node.js application.

---

## 8. Safety Restrictions Confirmation
- Production website (`https://anmolsandesh.org`), production database, DNS records, Cron configuration, and GitHub `main` (`cacd330d01638138bf9ce496835ea18fdc879929`) were **not** modified.
