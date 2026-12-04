-- =============================================================================
-- Anmol Sandesh Staging — Safe Idempotent MariaDB Recovery SQL (Migration 0003)
-- Target Database : u812583413_anmol_stg (MariaDB 10.x / phpMyAdmin)
-- Source Migration: drizzle/0003_robust_black_bird.sql
-- Strategy        : Non-destructive, idempotent only. Never drops, truncates,
--                   or recreates existing tables/rows (preserves ai_generation_jobs).
-- Note            : Run Step 1 verification first, take a backup export, then
--                   run this script in phpMyAdmin SQL / Import tab.
--                   Uses DATABASE() directly in every guard so partial-section
--                   runs in phpMyAdmin never suffer from an unset @db variable.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tables (CREATE TABLE IF NOT EXISTS for all 7 Phase 8 Newsroom tables)
--    If `ai_generation_jobs` already exists from the partial import, MySQL/MariaDB
--    leaves it and any rows completely untouched.
-- -----------------------------------------------------------------------------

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

-- -----------------------------------------------------------------------------
-- 2. Unique Constraints Guard (in case a pre-existing table lacked its UNIQUE key)
-- -----------------------------------------------------------------------------

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_jobs' AND INDEX_NAME='uq_ai_job_idempotency';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_jobs` ADD CONSTRAINT `uq_ai_job_idempotency` UNIQUE (`idempotency_key`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_articles' AND INDEX_NAME='uq_imported_source_urlhash';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_articles` ADD CONSTRAINT `uq_imported_source_urlhash` UNIQUE (`source_id`,`canonical_url_hash`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='rss_sources' AND INDEX_NAME='uq_rss_sources_feed_url';
SET @sql = IF(@exists=0, 'ALTER TABLE `rss_sources` ADD CONSTRAINT `uq_rss_sources_feed_url` UNIQUE (`feed_url`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 3. Idempotent Foreign Key Constraints (18 total from 0003_robust_black_bird.sql)
--    Checks KEY_COLUMN_USAGE by (table, column, referenced_table) so pre-existing
--    FKs from partial runs are detected regardless of constraint name, and uses
--    <= 64-char constraint names for all 4 previously oversized MariaDB identifiers.
-- -----------------------------------------------------------------------------

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_jobs' AND COLUMN_NAME='imported_article_id' AND REFERENCED_TABLE_NAME='imported_articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_jobs` ADD CONSTRAINT `ai_generation_jobs_imported_article_id_imported_articles_id_fk` FOREIGN KEY (`imported_article_id`) REFERENCES `imported_articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_jobs' AND COLUMN_NAME='target_category_id' AND REFERENCED_TABLE_NAME='categories';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_jobs` ADD CONSTRAINT `ai_generation_jobs_target_category_id_categories_id_fk` FOREIGN KEY (`target_category_id`) REFERENCES `categories`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_jobs' AND COLUMN_NAME='requested_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_jobs` ADD CONSTRAINT `ai_generation_jobs_requested_by_users_id_fk` FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_results' AND COLUMN_NAME='job_id' AND REFERENCED_TABLE_NAME='ai_generation_jobs';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_results` ADD CONSTRAINT `ai_generation_results_job_id_ai_generation_jobs_id_fk` FOREIGN KEY (`job_id`) REFERENCES `ai_generation_jobs`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_results' AND COLUMN_NAME='imported_article_id' AND REFERENCED_TABLE_NAME='imported_articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_results` ADD CONSTRAINT `fk_agr_imported_article` FOREIGN KEY (`imported_article_id`) REFERENCES `imported_articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_results' AND COLUMN_NAME='cms_article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_results` ADD CONSTRAINT `ai_generation_results_cms_article_id_articles_id_fk` FOREIGN KEY (`cms_article_id`) REFERENCES `articles`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_results' AND COLUMN_NAME='reviewed_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_generation_results` ADD CONSTRAINT `ai_generation_results_reviewed_by_users_id_fk` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_provider_configs' AND COLUMN_NAME='updated_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `ai_provider_configs` ADD CONSTRAINT `ai_provider_configs_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_article_duplicates' AND COLUMN_NAME='imported_article_id' AND REFERENCED_TABLE_NAME='imported_articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_article_duplicates` ADD CONSTRAINT `fk_iad_imported_article` FOREIGN KEY (`imported_article_id`) REFERENCES `imported_articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_article_duplicates' AND COLUMN_NAME='matched_imported_article_id' AND REFERENCED_TABLE_NAME='imported_articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_article_duplicates` ADD CONSTRAINT `fk_iad_matched_imported` FOREIGN KEY (`matched_imported_article_id`) REFERENCES `imported_articles`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_article_duplicates' AND COLUMN_NAME='matched_cms_article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_article_duplicates` ADD CONSTRAINT `fk_iad_matched_cms` FOREIGN KEY (`matched_cms_article_id`) REFERENCES `articles`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_article_duplicates' AND COLUMN_NAME='reviewed_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_article_duplicates` ADD CONSTRAINT `imported_article_duplicates_reviewed_by_users_id_fk` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_articles' AND COLUMN_NAME='source_id' AND REFERENCED_TABLE_NAME='rss_sources';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_articles` ADD CONSTRAINT `imported_articles_source_id_rss_sources_id_fk` FOREIGN KEY (`source_id`) REFERENCES `rss_sources`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_articles' AND COLUMN_NAME='fetch_run_id' AND REFERENCED_TABLE_NAME='rss_fetch_runs';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_articles` ADD CONSTRAINT `imported_articles_fetch_run_id_rss_fetch_runs_id_fk` FOREIGN KEY (`fetch_run_id`) REFERENCES `rss_fetch_runs`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_articles' AND COLUMN_NAME='excluded_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `imported_articles` ADD CONSTRAINT `imported_articles_excluded_by_users_id_fk` FOREIGN KEY (`excluded_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='rss_fetch_runs' AND COLUMN_NAME='source_id' AND REFERENCED_TABLE_NAME='rss_sources';
SET @sql = IF(@exists=0, 'ALTER TABLE `rss_fetch_runs` ADD CONSTRAINT `rss_fetch_runs_source_id_rss_sources_id_fk` FOREIGN KEY (`source_id`) REFERENCES `rss_sources`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='rss_fetch_runs' AND COLUMN_NAME='triggered_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `rss_fetch_runs` ADD CONSTRAINT `rss_fetch_runs_triggered_by_users_id_fk` FOREIGN KEY (`triggered_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='rss_sources' AND COLUMN_NAME='created_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `rss_sources` ADD CONSTRAINT `rss_sources_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 4. Idempotent Secondary Indexes (11 total from 0003_robust_black_bird.sql)
-- -----------------------------------------------------------------------------

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_jobs' AND INDEX_NAME='idx_ai_job_status_retry';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ai_job_status_retry` ON `ai_generation_jobs` (`status`,`next_retry_at`,`locked_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_jobs' AND INDEX_NAME='idx_ai_job_article';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ai_job_article` ON `ai_generation_jobs` (`imported_article_id`,`created_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_results' AND INDEX_NAME='idx_ai_results_status';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ai_results_status` ON `ai_generation_results` (`editorial_status`,`created_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_generation_results' AND INDEX_NAME='idx_ai_results_imported';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ai_results_imported` ON `ai_generation_results` (`imported_article_id`,`revision_number`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ai_provider_configs' AND INDEX_NAME='idx_ai_provider_active';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ai_provider_active` ON `ai_provider_configs` (`is_active`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_article_duplicates' AND INDEX_NAME='idx_dup_imported_article';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_dup_imported_article` ON `imported_article_duplicates` (`imported_article_id`,`review_status`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_articles' AND INDEX_NAME='idx_imported_urlhash';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_imported_urlhash` ON `imported_articles` (`canonical_url_hash`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_articles' AND INDEX_NAME='idx_imported_status_created';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_imported_status_created` ON `imported_articles` (`status`,`created_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='imported_articles' AND INDEX_NAME='idx_imported_guid';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_imported_guid` ON `imported_articles` (`source_id`,`guid`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='rss_fetch_runs' AND INDEX_NAME='idx_rss_fetch_runs_source_status';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_rss_fetch_runs_source_status` ON `rss_fetch_runs` (`source_id`,`status`,`started_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='rss_sources' AND INDEX_NAME='idx_rss_sources_active_poll';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_rss_sources_active_poll` ON `rss_sources` (`is_active`,`last_attempt_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 5. Post-Recovery Verification Summary Query (Expected: 7 / 18 / 11 / 3)
-- -----------------------------------------------------------------------------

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
     AND INDEX_NAME IN (
       'idx_ai_job_status_retry','idx_ai_job_article',
       'idx_ai_results_status','idx_ai_results_imported',
       'idx_ai_provider_active','idx_dup_imported_article',
       'idx_imported_urlhash','idx_imported_status_created','idx_imported_guid',
       'idx_rss_fetch_runs_source_status','idx_rss_sources_active_poll'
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

-- -----------------------------------------------------------------------------
-- 6. Drizzle Migration History Reconciliation (RUN ONLY AFTER VERIFYING 7/18/11/3)
--    Verified against node_modules/drizzle-orm/mysql-core/dialect.js &
--    drizzle/meta/_journal.json (tag 0003_robust_black_bird, when 1796330081879).
-- -----------------------------------------------------------------------------
-- INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
-- SELECT '1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464', 1796330081879
-- FROM DUAL
-- WHERE NOT EXISTS (
--   SELECT 1 FROM `__drizzle_migrations`
--   WHERE `created_at` >= 1796330081879
--      OR `hash` = '1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464'
-- );
