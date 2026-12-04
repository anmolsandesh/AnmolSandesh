# Phase 8D — Migration `0003` MariaDB / phpMyAdmin Recovery Plan

> [!WARNING]
> **Superseded for Execution (Historical Plan Only):** Do **not** copy or execute the inline SQL blocks below — that pre-Step-6 draft contained 4 Drizzle FK names exceeding MariaDB's 64-character identifier limit (`#1059`). Use [`drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`](../../drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql) and [`docs/reports/PHASE-8D-STEP-6A-FK-IDENTIFIER-FIX-REPORT.md`](./PHASE-8D-STEP-6A-FK-IDENTIFIER-FIX-REPORT.md) for phpMyAdmin execution.

**Target Database:** `u812583413_anmol_stg` (Staging Only)  
**Source Migration:** `drizzle/0003_robust_black_bird.sql` (`11,495` bytes, LF line endings)  
**Journal Metadata (`drizzle/meta/_journal.json`):** `idx: 3`, `tag: "0003_robust_black_bird"`, `when: 1796330081879`  
**Verified Migration SHA-256:** `1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464`  

---

## 1. Root Cause Analysis (`#1064 near '--> statement-breakpoint'`)

1. **Statement & Marker Count in `drizzle/0003_robust_black_bird.sql`:**
   - Total SQL DDL statements: **36** (`7` `CREATE TABLE`, `18` `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY`, `11` `CREATE INDEX`).
   - Total Drizzle delimiter markers: **35** occurrences of `--> statement-breakpoint`:
     - **Lines `23, 50, 64, 78, 104, 120, 145`**: standalone lines between `CREATE TABLE` blocks.
     - **Lines `146–173` (`28` markers)**: appended inline immediately after `;` (`;--> statement-breakpoint`).
2. **Why `drizzle-orm` Uses It vs Why MariaDB Rejects It:**
   - `node_modules/drizzle-orm/migrator.js` splits `.sql` files in JavaScript via `query.split("--> statement-breakpoint")` before executing individual queries through `mysql2`.
   - MariaDB and MySQL **only** recognize `--` as a SQL single-line comment when followed by whitespace (`-- `, `--\t`, `--\n`). Because `-->` has `>` as the third character, MariaDB treats `--> statement-breakpoint` as invalid SQL syntax (`ERROR 1064`) when imported directly through phpMyAdmin.
3. **Why Partial Application Occurred:**
   - Statement 1 (`CREATE TABLE ai_generation_jobs`, lines `1–22`) has **no** `--> statement-breakpoint` prefix before it, while subsequent statements are prefixed with `--> statement-breakpoint` once phpMyAdmin splits on `;`. Depending on phpMyAdmin's parser/error-handling mode, some statements (`36` queries parsed/attempted) ran partially while others aborted or failed with `#1064`.
   - **Rule:** Do **not** blindly re-import `drizzle/0003_robust_black_bird.sql` through phpMyAdmin and do **not** drop/truncate any partial tables.

---

## 2. Step 1 — Pre-Recovery Inspection Queries (Run in phpMyAdmin SQL Tab)

Run these read-only queries first on `u812583413_anmol_stg` to record what currently exists:

```sql
-- 1. Check which of the 7 expected newsroom tables already exist
SELECT TABLE_NAME, ENGINE, TABLE_ROWS, CREATE_TIME
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
    'rss_sources',
    'rss_fetch_runs',
    'imported_articles',
    'imported_article_duplicates',
    'ai_provider_configs',
    'ai_generation_jobs',
    'ai_generation_results'
  )
ORDER BY TABLE_NAME;

-- 2. Check existing columns on any already-created newsroom tables
SELECT TABLE_NAME, ORDINAL_POSITION, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
    'rss_sources',
    'rss_fetch_runs',
    'imported_articles',
    'imported_article_duplicates',
    'ai_provider_configs',
    'ai_generation_jobs',
    'ai_generation_results'
  )
ORDER BY TABLE_NAME, ORDINAL_POSITION;

-- 3. Check existing foreign key constraints on newsroom tables (expected: 18)
SELECT TABLE_NAME, CONSTRAINT_NAME, REFERENCED_TABLE_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE()
  AND REFERENCED_TABLE_NAME IS NOT NULL
  AND TABLE_NAME IN (
    'rss_sources',
    'rss_fetch_runs',
    'imported_articles',
    'imported_article_duplicates',
    'ai_provider_configs',
    'ai_generation_jobs',
    'ai_generation_results'
  )
ORDER BY TABLE_NAME, CONSTRAINT_NAME;

-- 4. Check existing indexes on newsroom tables (expected: 7 PRIMARY + 3 UNIQUE + 11 secondary = 21 index names)
SELECT DISTINCT TABLE_NAME, INDEX_NAME, NON_UNIQUE
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN (
    'rss_sources',
    'rss_fetch_runs',
    'imported_articles',
    'imported_article_duplicates',
    'ai_provider_configs',
    'ai_generation_jobs',
    'ai_generation_results'
  )
ORDER BY TABLE_NAME, INDEX_NAME;

-- 5. Inspect Drizzle migration history before recovery
SELECT id, `hash`, `created_at`
FROM `__drizzle_migrations`
ORDER BY `created_at` DESC;
```

> **Important Pre-Check:** If any table from step 2 exists with fewer columns than expected (unlikely, as `CREATE TABLE` is atomic in InnoDB/MariaDB), pause and inspect `SHOW CREATE TABLE <table_name>;` before proceeding.

---

## 3. Step 2 — Safe Idempotent MariaDB Recovery SQL Script

- **Safety guarantees:**
  - Contains **zero** `--> statement-breakpoint` markers.
  - Contains **zero** `DROP`, `TRUNCATE`, `DELETE`, or destructive `ALTER` statements.
  - Uses `CREATE TABLE IF NOT EXISTS` for all `7` tables.
  - Uses `information_schema.STATISTICS` + `PREPARE`/`EXECUTE` guards for all `3` unique indexes and `11` secondary indexes (safe even if run multiple times).
  - Uses `information_schema.TABLE_CONSTRAINTS` + `PREPARE`/`EXECUTE` guards for all `18` foreign keys (safe even if some constraints already exist).
- Take a fresh phpMyAdmin `.sql` export backup of `u812583413_anmol_stg` before running if you haven't created one since the partial import.

```sql
-- ============================================================================
-- Anmol Sandesh Staging Recovery SQL for Migration 0003 (MariaDB / phpMyAdmin)
-- Safe & Idempotent: creates only missing tables, unique keys, FKs, and indexes.
-- ============================================================================

SET @db = DATABASE();

-- ----------------------------------------------------------------------------
-- PART A: 7 Newsroom Tables (CREATE TABLE IF NOT EXISTS)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `ai_generation_jobs` (
  `id` char(36) NOT NULL,
  `imported_article_id` char(36) NOT NULL,
  `idempotency_key` varchar(128) NOT NULL,
  `target_category_id` char(36) NOT NULL,
  `editorial_instructions` text,
  `provider` enum('gemini','openai','anthropic','custom_openai') NOT NULL,
  `model_name` varchar(120) NOT NULL,
  `status` enum('pending','running','completed','failed','cancelled') NOT NULL DEFAULT 'pending',
  `attempt_count` tinyint unsigned NOT NULL DEFAULT 0,
  `max_attempts` tinyint unsigned NOT NULL DEFAULT 3,
  `next_retry_at` datetime(3),
  `locked_at` datetime(3),
  `started_at` datetime(3),
  `finished_at` datetime(3),
  `error_message` text,
  `requested_by` char(36) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT `ai_generation_jobs_id` PRIMARY KEY(`id`),
  CONSTRAINT `uq_ai_job_idempotency` UNIQUE(`idempotency_key`)
);

CREATE TABLE IF NOT EXISTS `ai_generation_results` (
  `id` char(36) NOT NULL,
  `job_id` char(36) NOT NULL,
  `imported_article_id` char(36) NOT NULL,
  `revision_number` int unsigned NOT NULL DEFAULT 1,
  `hindi_headline` varchar(255) NOT NULL,
  `hindi_subheadline` varchar(400) NOT NULL,
  `short_summary` text NOT NULL,
  `full_article_blocks_json` json NOT NULL,
  `seo_title` varchar(255) NOT NULL,
  `seo_description` varchar(400) NOT NULL,
  `suggested_category_slug` varchar(120) NOT NULL,
  `suggested_tags_json` json NOT NULL,
  `suggested_location` varchar(120),
  `suggested_image_description` text NOT NULL,
  `image_caption` varchar(500) NOT NULL,
  `source_attribution` varchar(255) NOT NULL,
  `original_source_url` varchar(500) NOT NULL,
  `editorial_status` enum('pending_review','saved_to_draft','approved','rejected') NOT NULL DEFAULT 'pending_review',
  `cms_article_id` char(36),
  `reviewed_by` char(36),
  `review_notes` text,
  `reviewed_at` datetime(3),
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `ai_generation_results_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `ai_provider_configs` (
  `id` char(36) NOT NULL,
  `provider` enum('gemini','openai','anthropic','custom_openai') NOT NULL DEFAULT 'gemini',
  `model_name` varchar(120) NOT NULL,
  `base_url` varchar(300),
  `temperature_tenths` tinyint unsigned NOT NULL DEFAULT 3,
  `max_tokens` int unsigned NOT NULL DEFAULT 2200,
  `editorial_instructions` text,
  `is_active` boolean NOT NULL DEFAULT true,
  `updated_by` char(36),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT `ai_provider_configs_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `imported_article_duplicates` (
  `id` char(36) NOT NULL,
  `imported_article_id` char(36) NOT NULL,
  `matched_imported_article_id` char(36),
  `matched_cms_article_id` char(36),
  `match_reason` enum('canonical_url','guid','headline_similarity','content_similarity') NOT NULL,
  `confidence_score` tinyint unsigned NOT NULL,
  `review_status` enum('pending','confirmed_duplicate','marked_distinct') NOT NULL DEFAULT 'pending',
  `reviewed_by` char(36),
  `reviewed_at` datetime(3),
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `imported_article_duplicates_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `imported_articles` (
  `id` char(36) NOT NULL,
  `source_id` char(36) NOT NULL,
  `fetch_run_id` char(36) NOT NULL,
  `guid` varchar(255),
  `canonical_url_hash` char(64) NOT NULL,
  `canonical_url` varchar(500) NOT NULL,
  `original_url` varchar(500) NOT NULL,
  `original_title` varchar(320) NOT NULL,
  `normalized_title` varchar(320) NOT NULL,
  `original_description` text,
  `original_author` varchar(160),
  `published_at` datetime(3),
  `extraction_status` enum('pending','extracted','failed','skipped') NOT NULL DEFAULT 'pending',
  `extracted_text` mediumtext,
  `extraction_error` text,
  `content_hash` char(64),
  `status` enum('new','duplicate','queued','generated','excluded','archived') NOT NULL DEFAULT 'new',
  `is_excluded` boolean NOT NULL DEFAULT false,
  `excluded_by` char(36),
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT `imported_articles_id` PRIMARY KEY(`id`),
  CONSTRAINT `uq_imported_source_urlhash` UNIQUE(`source_id`,`canonical_url_hash`)
);

CREATE TABLE IF NOT EXISTS `rss_fetch_runs` (
  `id` char(36) NOT NULL,
  `source_id` char(36) NOT NULL,
  `trigger_type` enum('manual','scheduled') NOT NULL DEFAULT 'manual',
  `status` enum('running','completed','failed') NOT NULL DEFAULT 'running',
  `http_status` smallint unsigned,
  `items_discovered` int unsigned NOT NULL DEFAULT 0,
  `items_new` int unsigned NOT NULL DEFAULT 0,
  `items_duplicate` int unsigned NOT NULL DEFAULT 0,
  `error_message` text,
  `started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `finished_at` datetime(3),
  `triggered_by` char(36),
  CONSTRAINT `rss_fetch_runs_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `rss_sources` (
  `id` char(36) NOT NULL,
  `name` varchar(160) NOT NULL,
  `website_url` varchar(500) NOT NULL,
  `feed_url` varchar(500) NOT NULL,
  `description` text,
  `language` varchar(24) NOT NULL DEFAULT 'hi',
  `geographic_coverage` varchar(120),
  `category_slugs_json` json NOT NULL,
  `priority` tinyint unsigned NOT NULL DEFAULT 5,
  `fetch_interval_minutes` int unsigned NOT NULL DEFAULT 60,
  `is_active` boolean NOT NULL DEFAULT true,
  `etag` varchar(255),
  `last_modified` varchar(255),
  `last_success_at` datetime(3),
  `last_attempt_at` datetime(3),
  `last_error` text,
  `total_fetched` int unsigned NOT NULL DEFAULT 0,
  `created_by` char(36) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT `rss_sources_id` PRIMARY KEY(`id`),
  CONSTRAINT `uq_rss_sources_feed_url` UNIQUE(`feed_url`)
);

-- ----------------------------------------------------------------------------
-- PART B: Idempotent Foreign Keys (18 Constraints)
-- ----------------------------------------------------------------------------

-- FK 1
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='ai_generation_jobs' AND CONSTRAINT_NAME='ai_generation_jobs_imported_article_id_imported_articles_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_jobs` ADD CONSTRAINT `ai_generation_jobs_imported_article_id_imported_articles_id_fk` FOREIGN KEY (`imported_article_id`) REFERENCES `imported_articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 2
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='ai_generation_jobs' AND CONSTRAINT_NAME='ai_generation_jobs_target_category_id_categories_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_jobs` ADD CONSTRAINT `ai_generation_jobs_target_category_id_categories_id_fk` FOREIGN KEY (`target_category_id`) REFERENCES `categories`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 3
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='ai_generation_jobs' AND CONSTRAINT_NAME='ai_generation_jobs_requested_by_users_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_jobs` ADD CONSTRAINT `ai_generation_jobs_requested_by_users_id_fk` FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 4
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='ai_generation_results' AND CONSTRAINT_NAME='ai_generation_results_job_id_ai_generation_jobs_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_results` ADD CONSTRAINT `ai_generation_results_job_id_ai_generation_jobs_id_fk` FOREIGN KEY (`job_id`) REFERENCES `ai_generation_jobs`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 5
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='ai_generation_results' AND CONSTRAINT_NAME='ai_generation_results_imported_article_id_imported_articles_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_results` ADD CONSTRAINT `ai_generation_results_imported_article_id_imported_articles_id_fk` FOREIGN KEY (`imported_article_id`) REFERENCES `imported_articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 6
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='ai_generation_results' AND CONSTRAINT_NAME='ai_generation_results_cms_article_id_articles_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_results` ADD CONSTRAINT `ai_generation_results_cms_article_id_articles_id_fk` FOREIGN KEY (`cms_article_id`) REFERENCES `articles`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 7
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='ai_generation_results' AND CONSTRAINT_NAME='ai_generation_results_reviewed_by_users_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_results` ADD CONSTRAINT `ai_generation_results_reviewed_by_users_id_fk` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 8
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='ai_provider_configs' AND CONSTRAINT_NAME='ai_provider_configs_updated_by_users_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_provider_configs` ADD CONSTRAINT `ai_provider_configs_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 9
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='imported_article_duplicates' AND CONSTRAINT_NAME='imported_article_duplicates_imported_article_id_imported_articles_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_article_duplicates` ADD CONSTRAINT `imported_article_duplicates_imported_article_id_imported_articles_id_fk` FOREIGN KEY (`imported_article_id`) REFERENCES `imported_articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 10
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='imported_article_duplicates' AND CONSTRAINT_NAME='imported_article_duplicates_matched_imported_article_id_imported_articles_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_article_duplicates` ADD CONSTRAINT `imported_article_duplicates_matched_imported_article_id_imported_articles_id_fk` FOREIGN KEY (`matched_imported_article_id`) REFERENCES `imported_articles`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 11
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='imported_article_duplicates' AND CONSTRAINT_NAME='imported_article_duplicates_matched_cms_article_id_articles_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_article_duplicates` ADD CONSTRAINT `imported_article_duplicates_matched_cms_article_id_articles_id_fk` FOREIGN KEY (`matched_cms_article_id`) REFERENCES `articles`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 12
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='imported_article_duplicates' AND CONSTRAINT_NAME='imported_article_duplicates_reviewed_by_users_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_article_duplicates` ADD CONSTRAINT `imported_article_duplicates_reviewed_by_users_id_fk` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 13
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='imported_articles' AND CONSTRAINT_NAME='imported_articles_source_id_rss_sources_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_articles` ADD CONSTRAINT `imported_articles_source_id_rss_sources_id_fk` FOREIGN KEY (`source_id`) REFERENCES `rss_sources`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 14
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='imported_articles' AND CONSTRAINT_NAME='imported_articles_fetch_run_id_rss_fetch_runs_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_articles` ADD CONSTRAINT `imported_articles_fetch_run_id_rss_fetch_runs_id_fk` FOREIGN KEY (`fetch_run_id`) REFERENCES `rss_fetch_runs`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 15
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='imported_articles' AND CONSTRAINT_NAME='imported_articles_excluded_by_users_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_articles` ADD CONSTRAINT `imported_articles_excluded_by_users_id_fk` FOREIGN KEY (`excluded_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 16
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='rss_fetch_runs' AND CONSTRAINT_NAME='rss_fetch_runs_source_id_rss_sources_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `rss_fetch_runs` ADD CONSTRAINT `rss_fetch_runs_source_id_rss_sources_id_fk` FOREIGN KEY (`source_id`) REFERENCES `rss_sources`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 17
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='rss_fetch_runs' AND CONSTRAINT_NAME='rss_fetch_runs_triggered_by_users_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `rss_fetch_runs` ADD CONSTRAINT `rss_fetch_runs_triggered_by_users_id_fk` FOREIGN KEY (`triggered_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- FK 18
SELECT COUNT(*) INTO @exists FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=@db AND TABLE_NAME='rss_sources' AND CONSTRAINT_NAME='rss_sources_created_by_users_id_fk' AND CONSTRAINT_TYPE='FOREIGN KEY';
SET @sql = IF(@exists=0, 'ALTER TABLE `rss_sources` ADD CONSTRAINT `rss_sources_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- ----------------------------------------------------------------------------
-- PART C: Idempotent Secondary Indexes (11 Explicit Indexes)
-- ----------------------------------------------------------------------------

-- IDX 1
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ai_generation_jobs' AND INDEX_NAME='idx_ai_job_status_retry';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ai_job_status_retry` ON `ai_generation_jobs` (`status`,`next_retry_at`,`locked_at`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- IDX 2
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ai_generation_jobs' AND INDEX_NAME='idx_ai_job_article';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ai_job_article` ON `ai_generation_jobs` (`imported_article_id`,`created_at`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- IDX 3
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ai_generation_results' AND INDEX_NAME='idx_ai_results_status';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ai_results_status` ON `ai_generation_results` (`editorial_status`,`created_at`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- IDX 4
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ai_generation_results' AND INDEX_NAME='idx_ai_results_imported';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ai_results_imported` ON `ai_generation_results` (`imported_article_id`,`revision_number`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- IDX 5
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='ai_provider_configs' AND INDEX_NAME='idx_ai_provider_active';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ai_provider_active` ON `ai_provider_configs` (`is_active`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- IDX 6
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='imported_article_duplicates' AND INDEX_NAME='idx_dup_imported_article';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_dup_imported_article` ON `imported_article_duplicates` (`imported_article_id`,`review_status`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- IDX 7
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='imported_articles' AND INDEX_NAME='idx_imported_urlhash';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_imported_urlhash` ON `imported_articles` (`canonical_url_hash`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- IDX 8
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='imported_articles' AND INDEX_NAME='idx_imported_status_created';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_imported_status_created` ON `imported_articles` (`status`,`created_at`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- IDX 9
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='imported_articles' AND INDEX_NAME='idx_imported_guid';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_imported_guid` ON `imported_articles` (`source_id`,`guid`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- IDX 10
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='rss_fetch_runs' AND INDEX_NAME='idx_rss_fetch_runs_source_status';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_rss_fetch_runs_source_status` ON `rss_fetch_runs` (`source_id`,`status`,`started_at`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

-- IDX 11
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='rss_sources' AND INDEX_NAME='idx_rss_sources_active_poll';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_rss_sources_active_poll` ON `rss_sources` (`is_active`,`last_attempt_at`)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
```

---

## 4. Step 3 — Post-Recovery Verification Queries (Run Before Touching `__drizzle_migrations`)

Confirm the counts match **exactly**:
- `table_count` = **`7`**
- `fk_count` = **`18`**
- `non_unique_index_count` = **`11`**
- `unique_index_count` = **`3`** (`uq_ai_job_idempotency`, `uq_imported_source_urlhash`, `uq_rss_sources_feed_url`)

```sql
SELECT
  (SELECT COUNT(*) FROM information_schema.TABLES
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME IN (
       'rss_sources','rss_fetch_runs','imported_articles',
       'imported_article_duplicates','ai_provider_configs',
       'ai_generation_jobs','ai_generation_results'
     )) AS table_count,

  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
   WHERE TABLE_SCHEMA = DATABASE()
     AND CONSTRAINT_TYPE = 'FOREIGN KEY'
     AND TABLE_NAME IN (
       'rss_sources','rss_fetch_runs','imported_articles',
       'imported_article_duplicates','ai_provider_configs',
       'ai_generation_jobs','ai_generation_results'
     )) AS fk_count,

  (SELECT COUNT(DISTINCT CONCAT(TABLE_NAME, '.', INDEX_NAME)) FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE()
     AND NON_UNIQUE = 1
     AND TABLE_NAME IN (
       'rss_sources','rss_fetch_runs','imported_articles',
       'imported_article_duplicates','ai_provider_configs',
       'ai_generation_jobs','ai_generation_results'
     )) AS secondary_index_count,

  (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE()
     AND NON_UNIQUE = 0
     AND INDEX_NAME <> 'PRIMARY'
     AND TABLE_NAME IN (
       'rss_sources','rss_fetch_runs','imported_articles',
       'imported_article_duplicates','ai_provider_configs',
       'ai_generation_jobs','ai_generation_results'
     )) AS unique_index_count;
```

---

## 5. Step 4 — Verified Drizzle Migration History Reconciliation (Only After Counts `7 / 18 / 11 / 3` Pass)

Inspection of `node_modules/drizzle-orm/mysql-core/dialect.js` (`lines 39–54`) confirms:
- Drizzle inserts `(hash, created_at)` into `__drizzle_migrations` after running a migration.
- On subsequent runs of `npm run db:migrate`, Drizzle checks `Number(lastDbMigration.created_at) < migration.folderMillis`.
- For `0003_robust_black_bird.sql` (LF, `11,495` bytes), the verified values are:
  - `hash`: `1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464`
  - `created_at` (`when` in `drizzle/meta/_journal.json`): `1796330081879`

**Only if `__drizzle_migrations` already exists on `u812583413_anmol_stg` AND Step 3 returned `7 / 18 / 11 / 3` AND `created_at = 1796330081879` is missing**, run:

```sql
INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
SELECT
  '1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464',
  1796330081879
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1
  FROM `__drizzle_migrations`
  WHERE `created_at` >= 1796330081879
     OR `hash` = '1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464'
);
```
*(If `npx tsx src/db/migrate.ts` is ever executed later on staging, having `1796330081879` recorded prevents Drizzle from re-executing `0003` and hitting `Table already exists`.)*
