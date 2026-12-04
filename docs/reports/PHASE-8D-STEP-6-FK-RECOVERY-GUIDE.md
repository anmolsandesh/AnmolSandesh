# Phase 8D — Step 6: MariaDB FK Identifier Fix & Migration 0003 Recovery Guide

- **Date:** 2026-12-04
- **Target Database:** `u812583413_anmol_stg` (Staging only — MariaDB / Hostinger `srv2204.hstgr.io:3306`)
- **Recovery SQL File:** [`drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`](../../drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql)
- **Original Drizzle Migration (Unmodified):** [`drizzle/0003_robust_black_bird.sql`](../../drizzle/0003_robust_black_bird.sql)

---

## 1. Root Cause of Step 5 Recovery Error (`#1059`)

When running the initial recovery script in phpMyAdmin, execution succeeded up through table creation, unique constraint guards, and the first 4 foreign key statements before halting on FK #5 with:

> `#1059 - Identifier name is too long: ai_generation_results_imported_article_id_imported_articles_id_fk`

MariaDB / MySQL enforces a strict **64-character limit** on identifier names (tables, columns, indexes, and foreign key constraint names). Auditing all **136** unique backticked identifiers in `drizzle/0003_robust_black_bird.sql` confirmed **exact 4 foreign key constraint names** exceeded 64 characters (while the remaining 14 FKs are `<= 62` characters, and all 7 tables, columns, 3 unique keys, and 11 secondary indexes are `<= 64` characters):

| FK # | Table & Referencing Column | Referenced Target & Action | Original Drizzle Constraint Name (Length) | Fixed MariaDB Constraint Name (Length) |
| :--- | :--- | :--- | :--- | :--- |
| 5 | `ai_generation_results.imported_article_id` | `imported_articles(id)` `ON DELETE CASCADE` | `ai_generation_results_imported_article_id_imported_articles_id_fk` (**65**) | `fk_agr_imported_article` (**23**) |
| 9 | `imported_article_duplicates.imported_article_id` | `imported_articles(id)` `ON DELETE CASCADE` | `imported_article_duplicates_imported_article_id_imported_articles_id_fk` (**71**) | `fk_iad_imported_article` (**23**) |
| 10 | `imported_article_duplicates.matched_imported_article_id` | `imported_articles(id)` `ON DELETE SET NULL` | `imported_article_duplicates_matched_imported_article_id_imported_articles_id_fk` (**79**) | `fk_iad_matched_imported` (**23**) |
| 11 | `imported_article_duplicates.matched_cms_article_id` | `articles(id)` `ON DELETE SET NULL` | `imported_article_duplicates_matched_cms_article_id_articles_id_fk` (**65**) | `fk_iad_matched_cms` (**18**) |

---

## 2. Recovery SQL Hardening Summary

[`drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`](../../drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql) has been updated to be safely re-runnable on a partially migrated staging database:

1. **Short, Deterministic Constraint Names:** Replaced all 4 oversized FK constraint names above with names `<= 23` characters; maximum identifier length across all **138** unique identifiers in the recovery file is now **62 characters** (`0` identifiers over 64 chars).
2. **`KEY_COLUMN_USAGE` Idempotency Guards:** Upgraded all 18 FK guards from checking `TABLE_CONSTRAINTS (CONSTRAINT_NAME)` to checking `information_schema.KEY_COLUMN_USAGE` by `(TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME)`. This ensures any of FKs #1–#4 (created during the interrupted phpMyAdmin run prior to FK #5) or pre-existing FKs on `ai_generation_jobs` are detected and skipped cleanly regardless of constraint name, preventing duplicate FKs.
3. **Zero Destructive DDL:** Keeps `CREATE TABLE IF NOT EXISTS` for all 7 tables and never runs `DROP`, `TRUNCATE`, `RENAME`, or `CREATE OR REPLACE`, preserving existing `ai_generation_jobs` rows and all existing staging tables/data.
4. **Accurate Summary Check (Part 5):** Part 5's `secondary_index_count` explicitly checks the 11 named secondary indexes (`idx_*`) so InnoDB's implicit FK backing indexes do not inflate the reported count above `11`.

### All 18 Expected Foreign Keys

| # | Table | Column | Referenced Table(Col) | `ON DELETE` | Constraint Name in Recovery SQL |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `ai_generation_jobs` | `imported_article_id` | `imported_articles(id)` | `cascade` | `ai_generation_jobs_imported_article_id_imported_articles_id_fk` |
| 2 | `ai_generation_jobs` | `target_category_id` | `categories(id)` | `restrict` | `ai_generation_jobs_target_category_id_categories_id_fk` |
| 3 | `ai_generation_jobs` | `requested_by` | `users(id)` | `restrict` | `ai_generation_jobs_requested_by_users_id_fk` |
| 4 | `ai_generation_results` | `job_id` | `ai_generation_jobs(id)` | `cascade` | `ai_generation_results_job_id_ai_generation_jobs_id_fk` |
| 5 | `ai_generation_results` | `imported_article_id` | `imported_articles(id)` | `cascade` | `fk_agr_imported_article` |
| 6 | `ai_generation_results` | `cms_article_id` | `articles(id)` | `set null` | `ai_generation_results_cms_article_id_articles_id_fk` |
| 7 | `ai_generation_results` | `reviewed_by` | `users(id)` | `set null` | `ai_generation_results_reviewed_by_users_id_fk` |
| 8 | `ai_provider_configs` | `updated_by` | `users(id)` | `set null` | `ai_provider_configs_updated_by_users_id_fk` |
| 9 | `imported_article_duplicates` | `imported_article_id` | `imported_articles(id)` | `cascade` | `fk_iad_imported_article` |
| 10 | `imported_article_duplicates` | `matched_imported_article_id` | `imported_articles(id)` | `set null` | `fk_iad_matched_imported` |
| 11 | `imported_article_duplicates` | `matched_cms_article_id` | `articles(id)` | `set null` | `fk_iad_matched_cms` |
| 12 | `imported_article_duplicates` | `reviewed_by` | `users(id)` | `set null` | `imported_article_duplicates_reviewed_by_users_id_fk` |
| 13 | `imported_articles` | `source_id` | `rss_sources(id)` | `cascade` | `imported_articles_source_id_rss_sources_id_fk` |
| 14 | `imported_articles` | `fetch_run_id` | `rss_fetch_runs(id)` | `cascade` | `imported_articles_fetch_run_id_rss_fetch_runs_id_fk` |
| 15 | `imported_articles` | `excluded_by` | `users(id)` | `set null` | `imported_articles_excluded_by_users_id_fk` |
| 16 | `rss_fetch_runs` | `source_id` | `rss_sources(id)` | `cascade` | `rss_fetch_runs_source_id_rss_sources_id_fk` |
| 17 | `rss_fetch_runs` | `triggered_by` | `users(id)` | `set null` | `rss_fetch_runs_triggered_by_users_id_fk` |
| 18 | `rss_sources` | `created_by` | `users(id)` | `restrict` | `rss_sources_created_by_users_id_fk` |

---

## 3. Exact phpMyAdmin Execution Steps (`u812583413_anmol_stg` Only)

> [!CAUTION]
> Verify phpMyAdmin's top breadcrumb shows **`Database: u812583413_anmol_stg`** before running any query. Do **not** touch the production database.

### Step A — Pre-Run Backup & Partial-State Inspection

1. In phpMyAdmin, select **`u812583413_anmol_stg`** -> **Export** -> **Quick** -> **SQL** -> **Go** to save a fresh pre-recovery `.sql` backup.
2. Open the **SQL** tab on `u812583413_anmol_stg` and run this read-only query to inspect what succeeded before `#1059`:

```sql
SELECT
  t.TABLE_NAME,
  t.TABLE_ROWS AS approx_rows,
  (SELECT COUNT(*) FROM information_schema.COLUMNS c
   WHERE c.TABLE_SCHEMA = DATABASE() AND c.TABLE_NAME = t.TABLE_NAME) AS column_count,
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS tc
   WHERE tc.TABLE_SCHEMA = DATABASE() AND tc.TABLE_NAME = t.TABLE_NAME
     AND tc.CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk_count,
  (SELECT COUNT(DISTINCT s.INDEX_NAME) FROM information_schema.STATISTICS s
   WHERE s.TABLE_SCHEMA = DATABASE() AND s.TABLE_NAME = t.TABLE_NAME
     AND s.NON_UNIQUE = 1) AS non_unique_indexes
FROM information_schema.TABLES t
WHERE t.TABLE_SCHEMA = DATABASE()
  AND t.TABLE_NAME IN (
    'rss_sources', 'rss_fetch_runs', 'imported_articles',
    'imported_article_duplicates', 'ai_provider_configs',
    'ai_generation_jobs', 'ai_generation_results'
  )
ORDER BY t.TABLE_NAME;

SELECT TABLE_NAME, CONSTRAINT_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE()
  AND REFERENCED_TABLE_NAME IS NOT NULL
  AND TABLE_NAME IN (
    'rss_sources', 'rss_fetch_runs', 'imported_articles',
    'imported_article_duplicates', 'ai_provider_configs',
    'ai_generation_jobs', 'ai_generation_results'
  )
ORDER BY TABLE_NAME, COLUMN_NAME;

SELECT `id`, `hash`, `created_at`
FROM `__drizzle_migrations`
ORDER BY `created_at` ASC;
```

Expected pre-run state: 7 newsroom tables present (from Part 1 succeeding before FK #5), up to 4 FKs already attached, `0` secondary `idx_*` indexes (since Part 4 hadn't executed yet), and `3` rows in `__drizzle_migrations`.

### Step B — Run Updated Recovery Script

1. Open **`u812583413_anmol_stg`** -> **Import** tab (or copy the full contents of [`drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`](../../drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql) into the **SQL** tab).
2. Click **Go** (`Import` or `SQL`).
3. Confirm there are **no `#1059`, `#1064`, or duplicate key errors**, and verify the final `SELECT` output at the bottom of the script reports:
   - `table_count = 7`
   - `fk_count = 18`
   - `secondary_index_count = 11`
   - `unique_index_count = 3`

### Step C — Full Column, Foreign Key & Index Verification

Run these read-only queries in the **SQL** tab on `u812583413_anmol_stg` to verify every object matches the Drizzle schema:

```sql
-- 1. Verify expected column counts per table
-- Expected:
--   ai_generation_jobs: 18
--   ai_generation_results: 23
--   ai_provider_configs: 10
--   imported_article_duplicates: 10
--   imported_articles: 21
--   rss_fetch_runs: 12
--   rss_sources: 20
SELECT TABLE_NAME, COUNT(*) AS column_count
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
    'rss_sources', 'rss_fetch_runs', 'imported_articles',
    'imported_article_duplicates', 'ai_provider_configs',
    'ai_generation_jobs', 'ai_generation_results'
  )
GROUP BY TABLE_NAME
ORDER BY TABLE_NAME;

-- 2. Verify all 18 Foreign Keys & ON DELETE rules
SELECT
  kcu.TABLE_NAME,
  kcu.CONSTRAINT_NAME,
  kcu.COLUMN_NAME,
  kcu.REFERENCED_TABLE_NAME,
  kcu.REFERENCED_COLUMN_NAME,
  rc.DELETE_RULE
FROM information_schema.KEY_COLUMN_USAGE kcu
JOIN information_schema.REFERENTIAL_CONSTRAINTS rc
  ON rc.CONSTRAINT_SCHEMA = kcu.TABLE_SCHEMA
 AND rc.TABLE_NAME = kcu.TABLE_NAME
 AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
WHERE kcu.TABLE_SCHEMA = DATABASE()
  AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
  AND kcu.TABLE_NAME IN (
    'rss_sources', 'rss_fetch_runs', 'imported_articles',
    'imported_article_duplicates', 'ai_provider_configs',
    'ai_generation_jobs', 'ai_generation_results'
  )
ORDER BY kcu.TABLE_NAME, kcu.COLUMN_NAME;

-- 3. Verify all 3 UNIQUE constraints and 11 secondary indexes
SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS columns_in_order
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
    'rss_sources', 'rss_fetch_runs', 'imported_articles',
    'imported_article_duplicates', 'ai_provider_configs',
    'ai_generation_jobs', 'ai_generation_results'
  )
  AND (
    INDEX_NAME LIKE 'uq_%'
    OR INDEX_NAME LIKE 'idx_%'
  )
GROUP BY TABLE_NAME, INDEX_NAME, NON_UNIQUE
ORDER BY TABLE_NAME, NON_UNIQUE, INDEX_NAME;
```

Expected counts from Query 1: `ai_generation_jobs (18)`, `ai_generation_results (23)`, `ai_provider_configs (10)`, `imported_article_duplicates (10)`, `imported_articles (21)`, `rss_fetch_runs (12)`, `rss_sources (20)`.
Expected rows from Query 2: **18** rows matching the FK table in Section 2.
Expected rows from Query 3: **3** `uq_*` rows (`NON_UNIQUE = 0`) and **11** `idx_*` rows (`NON_UNIQUE = 1`).

### Step D — Conditional `__drizzle_migrations` History Reconciliation

> [!IMPORTANT]
> Run this **ONLY AFTER** Step B returns `7 / 18 / 11 / 3` and Step C passes completely (18 FKs, 3 unique indexes, 11 secondary indexes, matching columns).
> Checked against `node_modules/drizzle-orm/migrator.js`, `node_modules/drizzle-orm/mysql-core/dialect.js`, and `drizzle/meta/_journal.json`: Drizzle identifies `0003_robust_black_bird.sql` using its raw LF byte SHA-256 hash and journal `when` timestamp (`1796330081879`).

```sql
INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
SELECT '1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464', 1796330081879
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM `__drizzle_migrations`
  WHERE `created_at` >= 1796330081879
     OR `hash` = '1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464'
);

SELECT `id`, `hash`, `created_at` FROM `__drizzle_migrations` ORDER BY `created_at` ASC;
```

Confirm `__drizzle_migrations` now contains **4 rows**, with row 4 having `created_at = 1796330081879`.

---

## 4. Verification Status & Scope

| Check | Status | Details |
| :--- | :--- | :--- |
| Static SQL validation (`check_recovery_sql.mjs`) | **PASS** | `24,965` bytes; `7` tables, `3` unique constraints, `18` FKs, `11` secondary indexes, `32` `PREPARE`/`EXECUTE`/`DEALLOCATE PREPARE` guards, `0` `statement-breakpoint`, `0` destructive DDL |
| MariaDB 64-char identifier audit (`check_ids.mjs`) | **PASS** | `0` identifiers over 64 chars across all `138` unique identifiers in recovery SQL (max length: `62` chars) |
| Protected files untouched (`git status`) | **PASS** | `drizzle/0003_robust_black_bird.sql`, `drizzle/meta/`, and `src/` remain clean/unmodified |
| Lint / TypeScript / Newsroom unit tests | **PASS** | `npm run lint` (exit 0), `npx tsc --noEmit` (exit 0), `npm run test:newsroom` (`12/12` passing, `0` failed, `0` skipped) |
| Live Staging DB (`u812583413_anmol_stg`) execution | **AWAITING OWNER phpMyAdmin RUN** | Hostinger MCP provides no SQL execution endpoint and remote MySQL connections list is empty (`[]`); owner must execute Steps A–D in phpMyAdmin and share the verification query output |
