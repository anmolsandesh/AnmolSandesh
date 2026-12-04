# Phase 8D — Step 5: Migration `0003` Recovery SQL & phpMyAdmin Execution Guide

**Target Database:** `u812583413_anmol_stg` (Staging Only)  
**Recovery SQL File:** `drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`  
**Original Migration File (Untouched):** `drizzle/0003_robust_black_bird.sql`  

---

## 1. Exact Database State Diagnosis (`35` Tables / `3` Migrations)

- **33 tables** from Migrations `0000`, `0001`, and `0002`
- **+ 1** `__drizzle_migrations` table (`3` recorded rows: `0000`, `0001`, `0002`)
- **+ 1** `ai_generation_jobs` table (Statement 1 of `drizzle/0003_robust_black_bird.sql`, lines `1–22`, which ran immediately before the first `--> statement-breakpoint` marker at line `23`)
- **Total observed in phpMyAdmin:** **`35` tables**

| Expected Newsroom Table | Current Status in `u812583413_anmol_stg` | Columns Expected | Indexes Expected | FKs Expected |
| :--- | :--- | :---: | :---: | :---: |
| `ai_generation_jobs` | **Exists (Partial: missing 2 secondary indexes & 3 FKs)** | 18 | PK + `uq_ai_job_idempotency` + `idx_ai_job_status_retry` + `idx_ai_job_article` | 3 |
| `ai_generation_results` | **Missing** | 23 | PK + `idx_ai_results_status` + `idx_ai_results_imported` | 4 |
| `ai_provider_configs` | **Missing** | 10 | PK + `idx_ai_provider_active` | 1 |
| `imported_article_duplicates` | **Missing** | 10 | PK + `idx_dup_imported_article` | 4 |
| `imported_articles` | **Missing** | 21 | PK + `uq_imported_source_urlhash` + 3 secondary indexes | 3 |
| `rss_fetch_runs` | **Missing** | 12 | PK + `idx_rss_fetch_runs_source_status` | 2 |
| `rss_sources` | **Missing** | 20 | PK + `uq_rss_sources_feed_url` + `idx_rss_sources_active_poll` | 1 |

---

## 2. Step-by-Step phpMyAdmin Recovery Instructions (`u812583413_anmol_stg`)

### Step 1: Verify Restorable Backup & Inspect `ai_generation_jobs`
1. Confirm you have a non-empty `.sql` export backup of `u812583413_anmol_stg` (**Export → Quick → SQL**).
2. In phpMyAdmin **SQL** tab, confirm `ai_generation_jobs` matches the Drizzle schema (`18` columns) before importing:
   ```sql
   SHOW COLUMNS FROM `ai_generation_jobs`;
   SHOW INDEX FROM `ai_generation_jobs`;
   SELECT COUNT(*) AS existing_job_rows FROM `ai_generation_jobs`;
   ```

### Step 2: Import / Run the Safe Recovery SQL
1. In phpMyAdmin for `u812583413_anmol_stg`, open **Import → Choose File** and select:
   `drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`
2. Click **Import** (or **Go**).
   - `ai_generation_jobs` and any rows inside it are preserved (`CREATE TABLE IF NOT EXISTS`).
   - All 6 missing newsroom tables, all 3 unique indexes (checked via `information_schema.STATISTICS`), all 18 foreign keys (checked via `information_schema.TABLE_CONSTRAINTS`), and all 11 secondary indexes (including the 2 missing indexes on `ai_generation_jobs`) are created cleanly without `#1064` errors.

### Step 3: Verify All 7 Tables, Columns, Indexes & Foreign Keys
The recovery script ends with a summary query returning:
- `table_count = 7`
- `fk_count = 18`
- `secondary_index_count = 11`
- `unique_index_count = 3`

Run this detailed check afterward if you want full per-table confirmation:
```sql
SELECT TABLE_NAME, COUNT(*) AS column_count
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
    'rss_sources','rss_fetch_runs','imported_articles',
    'imported_article_duplicates','ai_provider_configs',
    'ai_generation_jobs','ai_generation_results'
  )
GROUP BY TABLE_NAME
ORDER BY TABLE_NAME;

SELECT TABLE_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE()
  AND REFERENCED_TABLE_NAME IS NOT NULL
  AND TABLE_NAME IN (
    'rss_sources','rss_fetch_runs','imported_articles',
    'imported_article_duplicates','ai_provider_configs',
    'ai_generation_jobs','ai_generation_results'
  )
ORDER BY TABLE_NAME, CONSTRAINT_NAME;

SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS columns_in_index
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
    'rss_sources','rss_fetch_runs','imported_articles',
    'imported_article_duplicates','ai_provider_configs',
    'ai_generation_jobs','ai_generation_results'
  )
GROUP BY TABLE_NAME, INDEX_NAME, NON_UNIQUE
ORDER BY TABLE_NAME, INDEX_NAME;
```

### Step 4: Drizzle Migration History Handling (`__drizzle_migrations`)
- Inspected `node_modules/drizzle-orm/migrator.js` (`lines 12–28`) and `node_modules/drizzle-orm/mysql-core/dialect.js` (`lines 39–55`):
  - `migrate()` inserts `hash` (`SHA-256` of raw `.sql` file bytes) and `created_at` (`when` timestamp from `drizzle/meta/_journal.json`) into `__drizzle_migrations`.
  - On future runs, Drizzle compares `Number(lastDbMigration.created_at) < migration.folderMillis`.
  - Verified exact values for `0003_robust_black_bird.sql` (LF, `11,495` bytes):
    - `hash`: `1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464`
    - `created_at`: `1796330081879`
- **Only after Step 3 confirms `7 / 18 / 11 / 3`**, execute this single statement in phpMyAdmin **SQL** tab:
  ```sql
  INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
  SELECT '1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464', 1796330081879
  FROM DUAL
  WHERE NOT EXISTS (
    SELECT 1 FROM `__drizzle_migrations`
    WHERE `created_at` >= 1796330081879
       OR `hash` = '1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464'
  );
  ```

---

## 3. MariaDB Compatibility Notes & Limitations
1. **`-->` Comment Syntax vs `-- `:** Stripped all `35` `--> statement-breakpoint` tokens; standard `-- ` SQL comments are preserved.
2. **`json` Column Alias:** MariaDB 10.2.7+ maps `json` to `LONGTEXT` + `JSON_VALID()` check; already verified working in `0000_handy_rachel_grey.sql` on this same `u812583413_anmol_stg` server.
3. **`varchar(500)` Unique Key (`uq_rss_sources_feed_url`):** Uses `500 * 4 = 2000` bytes under `utf8mb4`, which requires InnoDB `innodb_large_prefix` (`3072`-byte limit, default in MariaDB 10.2.2+ / `DYNAMIC` row format).
4. **phpMyAdmin Multi-Query Session Variables (`@db`, `@exists`, `@sql`):** Each `PREPARE`/`EXECUTE`/`DEALLOCATE PREPARE` runs in the same SQL session during a phpMyAdmin Import or SQL tab execution. If executing blocks one-by-one manually, always include `SET @db = DATABASE();` at the top of that execution.
5. **`drizzle/` Folder Safety:** Placing the file inside `drizzle/recovery/` keeps `src/db/migrate.ts` and `drizzle-kit` cleanly separated because `drizzle-orm` reads only filenames indexed in `drizzle/meta/_journal.json`.
