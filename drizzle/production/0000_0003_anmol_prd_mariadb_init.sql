-- =============================================================================
-- Anmol Sandesh Production — Complete MariaDB Fresh-DB Schema SQL (0000-0003)
-- Target Database : u812583413_anmol_prd (Dedicated Production DB ONLY)
-- Source Files    : drizzle/0000..0003 + MariaDB <=64-char FK length fixes
-- Strategy        : Idempotent & non-destructive (no breakpoint markers,
--                   no identifiers > 64 chars, uses DATABASE() directly).
-- Safety Rules    : 1. Run ONLY on empty/backed-up u812583413_anmol_prd.
--                   2. NEVER import into staging u812583413_anmol_stg.
--                   3. Contains zero sample content, users, sessions, or secrets.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Pre-Import Check (Run this SELECT first in phpMyAdmin; confirm prod DB
--    and 0 existing application tables before importing the full script below)
-- -----------------------------------------------------------------------------
-- SELECT DATABASE() AS active_db, COUNT(*) AS existing_tables
-- FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE();

-- -----------------------------------------------------------------------------
-- 1. Application Tables (40 total: 33 core from 0000 + 7 newsroom from 0003)
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `password_reset_tokens` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`token_hash` char(64) NOT NULL,
	`requested_ip` varchar(45),
	`expires_at` datetime(3) NOT NULL,
	`used_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `password_reset_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_prt_token_hash` UNIQUE(`token_hash`)
);

CREATE TABLE IF NOT EXISTS `permissions` (
	`id` char(36) NOT NULL,
	`code` varchar(64) NOT NULL,
	`module` varchar(40) NOT NULL,
	`description` varchar(255) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_permissions_code` UNIQUE(`code`)
);

CREATE TABLE IF NOT EXISTS `role_permissions` (
	`role_id` char(36) NOT NULL,
	`permission_id` char(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_role_permissions` PRIMARY KEY(`role_id`,`permission_id`)
);

CREATE TABLE IF NOT EXISTS `roles` (
	`id` char(36) NOT NULL,
	`slug` varchar(40) NOT NULL,
	`label_hi` varchar(80) NOT NULL,
	`label_en` varchar(80) NOT NULL,
	`description` varchar(255) NOT NULL,
	`hierarchy_rank` tinyint unsigned NOT NULL,
	`is_system` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_roles_slug` UNIQUE(`slug`)
);

CREATE TABLE IF NOT EXISTS `sessions` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`token_hash` char(64) NOT NULL,
	`ip_address` varchar(45),
	`user_agent` varchar(512),
	`expires_at` datetime(3) NOT NULL,
	`revoked_at` datetime(3),
	`last_seen_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_sessions_token_hash` UNIQUE(`token_hash`)
);

CREATE TABLE IF NOT EXISTS `user_roles` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`role_id` char(36) NOT NULL,
	`assigned_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `user_roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_user_roles_pair` UNIQUE(`user_id`,`role_id`)
);

CREATE TABLE IF NOT EXISTS `users` (
	`id` char(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`email` varchar(191) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`primary_role_id` char(36) NOT NULL,
	`avatar_media_id` char(36),
	`designation` varchar(120),
	`bio` text,
	`is_active` boolean NOT NULL DEFAULT true,
	`failed_login_attempts` int unsigned NOT NULL DEFAULT 0,
	`locked_until` datetime(3),
	`last_login_at` datetime(3),
	`password_changed_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` datetime(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_users_email` UNIQUE(`email`)
);

CREATE TABLE IF NOT EXISTS `media_assets` (
	`id` char(36) NOT NULL,
	`folder_id` char(36),
	`file_name` varchar(255) NOT NULL,
	`storage_driver` enum('local_disk','s3','r2','cloudinary') NOT NULL DEFAULT 'local_disk',
	`storage_key` varchar(255) NOT NULL,
	`public_url` varchar(500) NOT NULL,
	`mime_type` varchar(100) NOT NULL,
	`asset_kind` enum('image','graphic','pdf','video','document') NOT NULL DEFAULT 'image',
	`size_bytes` bigint unsigned NOT NULL DEFAULT 0,
	`width` int unsigned,
	`height` int unsigned,
	`checksum_sha256` char(64) NOT NULL,
	`title` varchar(200) NOT NULL,
	`alt_text` varchar(255) NOT NULL,
	`caption` varchar(500),
	`credit` varchar(160),
	`uploaded_by` char(36) NOT NULL,
	`is_sample` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` datetime(3),
	CONSTRAINT `media_assets_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_media_assets_storage_key` UNIQUE(`storage_key`)
);

CREATE TABLE IF NOT EXISTS `media_folders` (
	`id` char(36) NOT NULL,
	`parent_id` char(36),
	`name` varchar(100) NOT NULL,
	`slug` varchar(120) NOT NULL,
	`created_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `media_folders_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_media_folders_slug` UNIQUE(`slug`)
);

CREATE TABLE IF NOT EXISTS `media_metadata` (
	`media_id` char(36) NOT NULL,
	`variants_json` json,
	`exif_json` json,
	`page_count` int unsigned,
	`dominant_color` char(7),
	`processed_at` datetime(3),
	CONSTRAINT `media_metadata_media_id` PRIMARY KEY(`media_id`)
);

CREATE TABLE IF NOT EXISTS `article_authors` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`user_id` char(36),
	`byline_name` varchar(120) NOT NULL,
	`author_role` enum('primary_author','co_author','bureau','editor') NOT NULL DEFAULT 'primary_author',
	`sort_order` tinyint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `article_authors_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `article_categories` (
	`article_id` char(36) NOT NULL,
	`category_id` char(36) NOT NULL,
	`subcategory_id` char(36),
	`is_primary` boolean NOT NULL DEFAULT false,
	CONSTRAINT `pk_article_categories` PRIMARY KEY(`article_id`,`category_id`)
);

CREATE TABLE IF NOT EXISTS `article_images` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`media_id` char(36),
	`image_url` varchar(500) NOT NULL,
	`usage_type` enum('featured','inline','gallery') NOT NULL DEFAULT 'inline',
	`caption_override` varchar(255),
	`sort_order` tinyint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `article_images_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `article_revisions` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`revision_number` int unsigned NOT NULL,
	`title` varchar(255) NOT NULL,
	`summary` text NOT NULL,
	`content_blocks_json` json NOT NULL,
	`seo_title` varchar(255),
	`seo_description` varchar(400),
	`change_note` varchar(255),
	`edited_by` char(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `article_revisions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_article_revision_num` UNIQUE(`article_id`,`revision_number`)
);

CREATE TABLE IF NOT EXISTS `article_sources` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`source_name` varchar(160) NOT NULL,
	`source_type` enum('sample','editorial','rss','ai','original','news_agency','curated') NOT NULL,
	`source_url` varchar(500),
	`attribution_text` varchar(255),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `article_sources_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `article_tags` (
	`article_id` char(36) NOT NULL,
	`tag_id` char(36) NOT NULL,
	CONSTRAINT `pk_article_tags` PRIMARY KEY(`article_id`,`tag_id`)
);

CREATE TABLE IF NOT EXISTS `articles` (
	`id` char(36) NOT NULL,
	`slug` varchar(191) NOT NULL,
	`title` varchar(255) NOT NULL,
	`subheadline` varchar(400),
	`summary` text NOT NULL,
	`content_blocks_json` json NOT NULL,
	`content_text` mediumtext NOT NULL,
	`primary_category_id` char(36) NOT NULL,
	`primary_subcategory_id` char(36),
	`district` varchar(80),
	`featured_media_id` char(36),
	`featured_image_url` varchar(500),
	`featured_image_alt` varchar(255),
	`featured_image_caption` varchar(500),
	`featured_image_attribution` varchar(200),
	`workflow_status` enum('draft','submitted','in_review','approved','scheduled','published','rejected','revision_requested','archived') NOT NULL DEFAULT 'draft',
	`source_type` enum('sample','editorial','rss','ai','original','news_agency','curated') NOT NULL DEFAULT 'editorial',
	`editorial_feedback` text,
	`read_time_minutes` tinyint unsigned NOT NULL DEFAULT 3,
	`is_lead` boolean NOT NULL DEFAULT false,
	`is_top_story` boolean NOT NULL DEFAULT false,
	`is_breaking` boolean NOT NULL DEFAULT false,
	`is_trending` boolean NOT NULL DEFAULT false,
	`is_sample` boolean NOT NULL DEFAULT false,
	`location` varchar(120),
	`seo_title` varchar(255),
	`seo_description` varchar(400),
	`canonical_url` varchar(255),
	`view_count` bigint unsigned NOT NULL DEFAULT 0,
	`created_by` char(36) NOT NULL,
	`updated_by` char(36),
	`published_by` char(36),
	`published_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` datetime(3),
	CONSTRAINT `articles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_articles_slug` UNIQUE(`slug`)
);

CREATE TABLE IF NOT EXISTS `categories` (
	`id` char(36) NOT NULL,
	`slug` varchar(64) NOT NULL,
	`name_hi` varchar(80) NOT NULL,
	`name_en` varchar(80) NOT NULL,
	`href` varchar(128) NOT NULL,
	`description` varchar(500) NOT NULL,
	`accent_color` varchar(16),
	`nav_order` int unsigned NOT NULL DEFAULT 0,
	`show_in_nav` boolean NOT NULL DEFAULT true,
	`is_enabled` boolean NOT NULL DEFAULT true,
	`is_sample` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` datetime(3),
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_categories_slug` UNIQUE(`slug`)
);

CREATE TABLE IF NOT EXISTS `subcategories` (
	`id` char(36) NOT NULL,
	`category_id` char(36) NOT NULL,
	`slug` varchar(64) NOT NULL,
	`name_hi` varchar(80) NOT NULL,
	`name_en` varchar(80) NOT NULL,
	`href` varchar(160) NOT NULL,
	`kind` enum('topic','district','beat') NOT NULL DEFAULT 'topic',
	`sort_order` int unsigned NOT NULL DEFAULT 0,
	`is_enabled` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` datetime(3),
	CONSTRAINT `subcategories_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_subcategories_cat_slug` UNIQUE(`category_id`,`slug`)
);

CREATE TABLE IF NOT EXISTS `tags` (
	`id` char(36) NOT NULL,
	`slug` varchar(120) NOT NULL,
	`name` varchar(120) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_tags_slug` UNIQUE(`slug`)
);

CREATE TABLE IF NOT EXISTS `article_status_history` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`from_status` varchar(32) NOT NULL,
	`to_status` varchar(32) NOT NULL,
	`changed_by` char(36) NOT NULL,
	`reason` varchar(500),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `article_status_history_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `editorial_comments` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`author_id` char(36) NOT NULL,
	`parent_comment_id` char(36),
	`body` text NOT NULL,
	`is_resolved` boolean NOT NULL DEFAULT false,
	`resolved_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `editorial_comments_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `editorial_reviews` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`reviewer_id` char(36) NOT NULL,
	`decision` enum('assigned','in_review','approved','revision_requested','rejected') NOT NULL,
	`notes` text,
	`checklist_json` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `editorial_reviews_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `scheduled_publications` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`scheduled_for` datetime(3) NOT NULL,
	`scheduled_by` char(36) NOT NULL,
	`job_status` enum('pending','published','cancelled','failed') NOT NULL DEFAULT 'pending',
	`executed_at` datetime(3),
	`error_message` varchar(500),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `scheduled_publications_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_sched_pub_article` UNIQUE(`article_id`)
);

CREATE TABLE IF NOT EXISTS `epaper_editions` (
	`id` char(36) NOT NULL,
	`publication_date` date NOT NULL,
	`city_edition` varchar(80) NOT NULL DEFAULT 'भोपाल',
	`edition_name` varchar(160) NOT NULL,
	`edition_number` varchar(64),
	`date_label` varchar(120) NOT NULL,
	`page_count` smallint unsigned NOT NULL DEFAULT 0,
	`cover_media_id` char(36),
	`cover_url` varchar(500) NOT NULL,
	`pdf_media_id` char(36),
	`pdf_url` varchar(500),
	`allow_download` boolean NOT NULL DEFAULT true,
	`status` enum('draft','published','archived') NOT NULL DEFAULT 'draft',
	`highlights_json` json NOT NULL,
	`editions_available_json` json NOT NULL,
	`is_sample` boolean NOT NULL DEFAULT false,
	`created_by` char(36) NOT NULL,
	`published_by` char(36),
	`published_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` datetime(3),
	CONSTRAINT `epaper_editions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_epaper_date_city` UNIQUE(`publication_date`,`city_edition`)
);

CREATE TABLE IF NOT EXISTS `epaper_pages` (
	`id` char(36) NOT NULL,
	`edition_id` char(36) NOT NULL,
	`page_number` smallint unsigned NOT NULL,
	`title` varchar(180) NOT NULL,
	`section_label` varchar(80) NOT NULL,
	`image_media_id` char(36),
	`thumbnail_media_id` char(36),
	`image_url` varchar(500) NOT NULL,
	`thumbnail_url` varchar(500) NOT NULL,
	`width` int unsigned NOT NULL DEFAULT 600,
	`height` int unsigned NOT NULL DEFAULT 800,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `epaper_pages_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_epaper_page_order` UNIQUE(`edition_id`,`page_number`)
);

CREATE TABLE IF NOT EXISTS `epaper_publication_history` (
	`id` char(36) NOT NULL,
	`edition_id` char(36) NOT NULL,
	`action` enum('created','pages_reordered','pdf_attached','published','unpublished','archived') NOT NULL,
	`actor_id` char(36) NOT NULL,
	`details_json` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `epaper_publication_history_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `breaking_news` (
	`id` char(36) NOT NULL,
	`headline` varchar(280) NOT NULL,
	`href` varchar(255) NOT NULL,
	`linked_article_id` char(36),
	`category_label` varchar(80) NOT NULL,
	`priority` enum('high','normal') NOT NULL DEFAULT 'normal',
	`sort_order` smallint unsigned NOT NULL DEFAULT 1,
	`is_active` boolean NOT NULL DEFAULT true,
	`is_sample` boolean NOT NULL DEFAULT false,
	`created_by` char(36) NOT NULL,
	`updated_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` datetime(3),
	CONSTRAINT `breaking_news_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `breaking_news_schedule` (
	`id` char(36) NOT NULL,
	`breaking_news_id` char(36) NOT NULL,
	`starts_at` datetime(3) NOT NULL,
	`ends_at` datetime(3) NOT NULL,
	`auto_expire` boolean NOT NULL DEFAULT true,
	`created_by` char(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `breaking_news_schedule_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `activity_logs` (
	`id` char(36) NOT NULL,
	`actor_user_id` char(36),
	`actor_name` varchar(120) NOT NULL,
	`actor_role_slug` varchar(40) NOT NULL,
	`action` varchar(120) NOT NULL,
	`entity_type` enum('news','category','media','epaper','breaking','user','settings','auth') NOT NULL,
	`entity_id` char(36),
	`entity_label` varchar(255) NOT NULL,
	`status` enum('success','warning','info') NOT NULL DEFAULT 'info',
	`details` varchar(500),
	`ip_address` varchar(45),
	`user_agent` varchar(255),
	`metadata_json` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `activity_logs_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `advertisement_slots` (
	`id` char(36) NOT NULL,
	`slot_key` varchar(64) NOT NULL,
	`name` varchar(120) NOT NULL,
	`placement` varchar(80) NOT NULL,
	`width_px` smallint unsigned NOT NULL,
	`height_px` smallint unsigned NOT NULL,
	`is_enabled` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `advertisement_slots_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_ad_slot_key` UNIQUE(`slot_key`)
);

CREATE TABLE IF NOT EXISTS `advertisements` (
	`id` char(36) NOT NULL,
	`slot_id` char(36) NOT NULL,
	`campaign_name` varchar(160) NOT NULL,
	`advertiser_name` varchar(160) NOT NULL,
	`creative_media_id` char(36),
	`creative_url` varchar(500),
	`target_url` varchar(500) NOT NULL,
	`alt_text` varchar(200) NOT NULL,
	`starts_at` datetime(3) NOT NULL,
	`ends_at` datetime(3) NOT NULL,
	`status` enum('draft','active','paused','ended') NOT NULL DEFAULT 'draft',
	`impression_count` bigint unsigned NOT NULL DEFAULT 0,
	`click_count` bigint unsigned NOT NULL DEFAULT 0,
	`created_by` char(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` datetime(3),
	CONSTRAINT `advertisements_id` PRIMARY KEY(`id`)
);

CREATE TABLE IF NOT EXISTS `site_settings` (
	`id` char(36) NOT NULL,
	`setting_key` varchar(80) NOT NULL,
	`site_name` varchar(160) NOT NULL,
	`tagline` varchar(255) NOT NULL,
	`contact_email` varchar(191) NOT NULL,
	`editorial_desk_phone` varchar(60) NOT NULL,
	`breaking_ticker_enabled` boolean NOT NULL DEFAULT true,
	`epaper_download_default` boolean NOT NULL DEFAULT true,
	`default_seo_title` varchar(180) NOT NULL,
	`default_seo_description` varchar(320) NOT NULL,
	`ad_slots_enabled` boolean NOT NULL DEFAULT true,
	`extra_config_json` json,
	`updated_by` char(36),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `site_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_site_settings_key` UNIQUE(`setting_key`)
);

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
-- 2. Migrations 0001 & 0002 Idempotent Column & Unique Constraint Guards
-- -----------------------------------------------------------------------------

SELECT COUNT(*) INTO @exists FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='categories' AND COLUMN_NAME='image_url';
SET @sql = IF(@exists=0, 'ALTER TABLE `categories` ADD `image_url` varchar(500)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='google_sub';
SET @sql = IF(@exists=0, 'ALTER TABLE `users` ADD `google_sub` varchar(128)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='email_verified_at';
SET @sql = IF(@exists=0, 'ALTER TABLE `users` ADD `email_verified_at` datetime(3)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND INDEX_NAME='uq_users_google_sub';
SET @sql = IF(@exists=0, 'ALTER TABLE `users` ADD CONSTRAINT `uq_users_google_sub` UNIQUE (`google_sub`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -----------------------------------------------------------------------------
-- 3. Idempotent Foreign Key Constraints (80 total: 62 from 0000 + 18 from 0003)
--    4 oversized 0003 FKs (>64 chars) shortened cleanly to <=23 chars for MariaDB.
-- -----------------------------------------------------------------------------

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='password_reset_tokens' AND COLUMN_NAME='user_id' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `password_reset_tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='role_permissions' AND COLUMN_NAME='role_id' AND REFERENCED_TABLE_NAME='roles';
SET @sql = IF(@exists=0, 'ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='role_permissions' AND COLUMN_NAME='permission_id' AND REFERENCED_TABLE_NAME='permissions';
SET @sql = IF(@exists=0, 'ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permission_id_permissions_id_fk` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='sessions' AND COLUMN_NAME='user_id' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='user_roles' AND COLUMN_NAME='user_id' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='user_roles' AND COLUMN_NAME='role_id' AND REFERENCED_TABLE_NAME='roles';
SET @sql = IF(@exists=0, 'ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='user_roles' AND COLUMN_NAME='assigned_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_assigned_by_users_id_fk` FOREIGN KEY (`assigned_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='primary_role_id' AND REFERENCED_TABLE_NAME='roles';
SET @sql = IF(@exists=0, 'ALTER TABLE `users` ADD CONSTRAINT `users_primary_role_id_roles_id_fk` FOREIGN KEY (`primary_role_id`) REFERENCES `roles`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='avatar_media_id' AND REFERENCED_TABLE_NAME='media_assets';
SET @sql = IF(@exists=0, 'ALTER TABLE `users` ADD CONSTRAINT `users_avatar_media_id_media_assets_id_fk` FOREIGN KEY (`avatar_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='media_assets' AND COLUMN_NAME='folder_id' AND REFERENCED_TABLE_NAME='media_folders';
SET @sql = IF(@exists=0, 'ALTER TABLE `media_assets` ADD CONSTRAINT `media_assets_folder_id_media_folders_id_fk` FOREIGN KEY (`folder_id`) REFERENCES `media_folders`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='media_assets' AND COLUMN_NAME='uploaded_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `media_assets` ADD CONSTRAINT `media_assets_uploaded_by_users_id_fk` FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='media_folders' AND COLUMN_NAME='parent_id' AND REFERENCED_TABLE_NAME='media_folders';
SET @sql = IF(@exists=0, 'ALTER TABLE `media_folders` ADD CONSTRAINT `media_folders_parent_id_media_folders_id_fk` FOREIGN KEY (`parent_id`) REFERENCES `media_folders`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='media_folders' AND COLUMN_NAME='created_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `media_folders` ADD CONSTRAINT `media_folders_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='media_metadata' AND COLUMN_NAME='media_id' AND REFERENCED_TABLE_NAME='media_assets';
SET @sql = IF(@exists=0, 'ALTER TABLE `media_metadata` ADD CONSTRAINT `media_metadata_media_id_media_assets_id_fk` FOREIGN KEY (`media_id`) REFERENCES `media_assets`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_authors' AND COLUMN_NAME='article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_authors` ADD CONSTRAINT `article_authors_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_authors' AND COLUMN_NAME='user_id' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_authors` ADD CONSTRAINT `article_authors_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_categories' AND COLUMN_NAME='article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_categories` ADD CONSTRAINT `article_categories_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_categories' AND COLUMN_NAME='category_id' AND REFERENCED_TABLE_NAME='categories';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_categories` ADD CONSTRAINT `article_categories_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_categories' AND COLUMN_NAME='subcategory_id' AND REFERENCED_TABLE_NAME='subcategories';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_categories` ADD CONSTRAINT `article_categories_subcategory_id_subcategories_id_fk` FOREIGN KEY (`subcategory_id`) REFERENCES `subcategories`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_images' AND COLUMN_NAME='article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_images` ADD CONSTRAINT `article_images_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_images' AND COLUMN_NAME='media_id' AND REFERENCED_TABLE_NAME='media_assets';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_images` ADD CONSTRAINT `article_images_media_id_media_assets_id_fk` FOREIGN KEY (`media_id`) REFERENCES `media_assets`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_revisions' AND COLUMN_NAME='article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_revisions` ADD CONSTRAINT `article_revisions_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_revisions' AND COLUMN_NAME='edited_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_revisions` ADD CONSTRAINT `article_revisions_edited_by_users_id_fk` FOREIGN KEY (`edited_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_sources' AND COLUMN_NAME='article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_sources` ADD CONSTRAINT `article_sources_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_tags' AND COLUMN_NAME='article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_tags` ADD CONSTRAINT `article_tags_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_tags' AND COLUMN_NAME='tag_id' AND REFERENCED_TABLE_NAME='tags';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_tags` ADD CONSTRAINT `article_tags_tag_id_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='articles' AND COLUMN_NAME='primary_category_id' AND REFERENCED_TABLE_NAME='categories';
SET @sql = IF(@exists=0, 'ALTER TABLE `articles` ADD CONSTRAINT `articles_primary_category_id_categories_id_fk` FOREIGN KEY (`primary_category_id`) REFERENCES `categories`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='articles' AND COLUMN_NAME='primary_subcategory_id' AND REFERENCED_TABLE_NAME='subcategories';
SET @sql = IF(@exists=0, 'ALTER TABLE `articles` ADD CONSTRAINT `articles_primary_subcategory_id_subcategories_id_fk` FOREIGN KEY (`primary_subcategory_id`) REFERENCES `subcategories`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='articles' AND COLUMN_NAME='featured_media_id' AND REFERENCED_TABLE_NAME='media_assets';
SET @sql = IF(@exists=0, 'ALTER TABLE `articles` ADD CONSTRAINT `articles_featured_media_id_media_assets_id_fk` FOREIGN KEY (`featured_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='articles' AND COLUMN_NAME='created_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `articles` ADD CONSTRAINT `articles_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='articles' AND COLUMN_NAME='updated_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `articles` ADD CONSTRAINT `articles_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='articles' AND COLUMN_NAME='published_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `articles` ADD CONSTRAINT `articles_published_by_users_id_fk` FOREIGN KEY (`published_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='subcategories' AND COLUMN_NAME='category_id' AND REFERENCED_TABLE_NAME='categories';
SET @sql = IF(@exists=0, 'ALTER TABLE `subcategories` ADD CONSTRAINT `subcategories_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_status_history' AND COLUMN_NAME='article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_status_history` ADD CONSTRAINT `article_status_history_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_status_history' AND COLUMN_NAME='changed_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `article_status_history` ADD CONSTRAINT `article_status_history_changed_by_users_id_fk` FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='editorial_comments' AND COLUMN_NAME='article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `editorial_comments` ADD CONSTRAINT `editorial_comments_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='editorial_comments' AND COLUMN_NAME='author_id' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `editorial_comments` ADD CONSTRAINT `editorial_comments_author_id_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='editorial_comments' AND COLUMN_NAME='parent_comment_id' AND REFERENCED_TABLE_NAME='editorial_comments';
SET @sql = IF(@exists=0, 'ALTER TABLE `editorial_comments` ADD CONSTRAINT `editorial_comments_parent_comment_id_editorial_comments_id_fk` FOREIGN KEY (`parent_comment_id`) REFERENCES `editorial_comments`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='editorial_comments' AND COLUMN_NAME='resolved_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `editorial_comments` ADD CONSTRAINT `editorial_comments_resolved_by_users_id_fk` FOREIGN KEY (`resolved_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='editorial_reviews' AND COLUMN_NAME='article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `editorial_reviews` ADD CONSTRAINT `editorial_reviews_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='editorial_reviews' AND COLUMN_NAME='reviewer_id' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `editorial_reviews` ADD CONSTRAINT `editorial_reviews_reviewer_id_users_id_fk` FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='scheduled_publications' AND COLUMN_NAME='article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `scheduled_publications` ADD CONSTRAINT `scheduled_publications_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='scheduled_publications' AND COLUMN_NAME='scheduled_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `scheduled_publications` ADD CONSTRAINT `scheduled_publications_scheduled_by_users_id_fk` FOREIGN KEY (`scheduled_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_editions' AND COLUMN_NAME='cover_media_id' AND REFERENCED_TABLE_NAME='media_assets';
SET @sql = IF(@exists=0, 'ALTER TABLE `epaper_editions` ADD CONSTRAINT `epaper_editions_cover_media_id_media_assets_id_fk` FOREIGN KEY (`cover_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_editions' AND COLUMN_NAME='pdf_media_id' AND REFERENCED_TABLE_NAME='media_assets';
SET @sql = IF(@exists=0, 'ALTER TABLE `epaper_editions` ADD CONSTRAINT `epaper_editions_pdf_media_id_media_assets_id_fk` FOREIGN KEY (`pdf_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_editions' AND COLUMN_NAME='created_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `epaper_editions` ADD CONSTRAINT `epaper_editions_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_editions' AND COLUMN_NAME='published_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `epaper_editions` ADD CONSTRAINT `epaper_editions_published_by_users_id_fk` FOREIGN KEY (`published_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_pages' AND COLUMN_NAME='edition_id' AND REFERENCED_TABLE_NAME='epaper_editions';
SET @sql = IF(@exists=0, 'ALTER TABLE `epaper_pages` ADD CONSTRAINT `epaper_pages_edition_id_epaper_editions_id_fk` FOREIGN KEY (`edition_id`) REFERENCES `epaper_editions`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_pages' AND COLUMN_NAME='image_media_id' AND REFERENCED_TABLE_NAME='media_assets';
SET @sql = IF(@exists=0, 'ALTER TABLE `epaper_pages` ADD CONSTRAINT `epaper_pages_image_media_id_media_assets_id_fk` FOREIGN KEY (`image_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_pages' AND COLUMN_NAME='thumbnail_media_id' AND REFERENCED_TABLE_NAME='media_assets';
SET @sql = IF(@exists=0, 'ALTER TABLE `epaper_pages` ADD CONSTRAINT `epaper_pages_thumbnail_media_id_media_assets_id_fk` FOREIGN KEY (`thumbnail_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_publication_history' AND COLUMN_NAME='edition_id' AND REFERENCED_TABLE_NAME='epaper_editions';
SET @sql = IF(@exists=0, 'ALTER TABLE `epaper_publication_history` ADD CONSTRAINT `epaper_publication_history_edition_id_epaper_editions_id_fk` FOREIGN KEY (`edition_id`) REFERENCES `epaper_editions`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_publication_history' AND COLUMN_NAME='actor_id' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `epaper_publication_history` ADD CONSTRAINT `epaper_publication_history_actor_id_users_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='breaking_news' AND COLUMN_NAME='linked_article_id' AND REFERENCED_TABLE_NAME='articles';
SET @sql = IF(@exists=0, 'ALTER TABLE `breaking_news` ADD CONSTRAINT `breaking_news_linked_article_id_articles_id_fk` FOREIGN KEY (`linked_article_id`) REFERENCES `articles`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='breaking_news' AND COLUMN_NAME='created_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `breaking_news` ADD CONSTRAINT `breaking_news_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='breaking_news' AND COLUMN_NAME='updated_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `breaking_news` ADD CONSTRAINT `breaking_news_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='breaking_news_schedule' AND COLUMN_NAME='breaking_news_id' AND REFERENCED_TABLE_NAME='breaking_news';
SET @sql = IF(@exists=0, 'ALTER TABLE `breaking_news_schedule` ADD CONSTRAINT `breaking_news_schedule_breaking_news_id_breaking_news_id_fk` FOREIGN KEY (`breaking_news_id`) REFERENCES `breaking_news`(`id`) ON DELETE cascade ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='breaking_news_schedule' AND COLUMN_NAME='created_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `breaking_news_schedule` ADD CONSTRAINT `breaking_news_schedule_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='activity_logs' AND COLUMN_NAME='actor_user_id' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_actor_user_id_users_id_fk` FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='advertisements' AND COLUMN_NAME='slot_id' AND REFERENCED_TABLE_NAME='advertisement_slots';
SET @sql = IF(@exists=0, 'ALTER TABLE `advertisements` ADD CONSTRAINT `advertisements_slot_id_advertisement_slots_id_fk` FOREIGN KEY (`slot_id`) REFERENCES `advertisement_slots`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='advertisements' AND COLUMN_NAME='creative_media_id' AND REFERENCED_TABLE_NAME='media_assets';
SET @sql = IF(@exists=0, 'ALTER TABLE `advertisements` ADD CONSTRAINT `advertisements_creative_media_id_media_assets_id_fk` FOREIGN KEY (`creative_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='advertisements' AND COLUMN_NAME='created_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `advertisements` ADD CONSTRAINT `advertisements_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='site_settings' AND COLUMN_NAME='updated_by' AND REFERENCED_TABLE_NAME='users';
SET @sql = IF(@exists=0, 'ALTER TABLE `site_settings` ADD CONSTRAINT `site_settings_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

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
-- 4. Idempotent Secondary Indexes (37 total: 26 from 0000 + 11 from 0003)
-- -----------------------------------------------------------------------------

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='password_reset_tokens' AND INDEX_NAME='idx_prt_user_expires';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_prt_user_expires` ON `password_reset_tokens` (`user_id`,`expires_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='sessions' AND INDEX_NAME='idx_sessions_user_active';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_sessions_user_active` ON `sessions` (`user_id`,`revoked_at`,`expires_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND INDEX_NAME='idx_users_active_role';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_users_active_role` ON `users` (`is_active`,`primary_role_id`,`deleted_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='media_assets' AND INDEX_NAME='idx_media_kind_date';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_media_kind_date` ON `media_assets` (`asset_kind`,`deleted_at`,`created_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='media_assets' AND INDEX_NAME='idx_media_checksum';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_media_checksum` ON `media_assets` (`checksum_sha256`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_authors' AND INDEX_NAME='idx_article_authors_article';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_article_authors_article` ON `article_authors` (`article_id`,`sort_order`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_authors' AND INDEX_NAME='idx_article_authors_user';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_article_authors_user` ON `article_authors` (`user_id`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_images' AND INDEX_NAME='idx_article_images_art';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_article_images_art` ON `article_images` (`article_id`,`usage_type`,`sort_order`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_sources' AND INDEX_NAME='idx_article_sources_art';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_article_sources_art` ON `article_sources` (`article_id`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='articles' AND INDEX_NAME='idx_articles_pub_feed';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_articles_pub_feed` ON `articles` (`workflow_status`,`published_at`,`deleted_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='articles' AND INDEX_NAME='idx_articles_cat_feed';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_articles_cat_feed` ON `articles` (`primary_category_id`,`workflow_status`,`published_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='articles' AND INDEX_NAME='idx_articles_flags';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_articles_flags` ON `articles` (`is_lead`,`is_top_story`,`is_breaking`,`is_trending`,`workflow_status`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='articles' AND INDEX_NAME='idx_articles_author';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_articles_author` ON `articles` (`created_by`,`workflow_status`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='categories' AND INDEX_NAME='idx_categories_nav';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_categories_nav` ON `categories` (`is_enabled`,`show_in_nav`,`nav_order`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='article_status_history' AND INDEX_NAME='idx_status_history_art';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_status_history_art` ON `article_status_history` (`article_id`,`created_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='editorial_comments' AND INDEX_NAME='idx_comments_article';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_comments_article` ON `editorial_comments` (`article_id`,`created_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='editorial_reviews' AND INDEX_NAME='idx_reviews_article';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_reviews_article` ON `editorial_reviews` (`article_id`,`created_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='scheduled_publications' AND INDEX_NAME='idx_sched_pub_due';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_sched_pub_due` ON `scheduled_publications` (`job_status`,`scheduled_for`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_editions' AND INDEX_NAME='idx_epaper_pub';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_epaper_pub` ON `epaper_editions` (`status`,`publication_date`,`deleted_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='epaper_publication_history' AND INDEX_NAME='idx_epaper_hist_edition';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_epaper_hist_edition` ON `epaper_publication_history` (`edition_id`,`created_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='breaking_news' AND INDEX_NAME='idx_breaking_active';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_breaking_active` ON `breaking_news` (`is_active`,`priority`,`sort_order`,`deleted_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='breaking_news_schedule' AND INDEX_NAME='idx_breaking_sched_window';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_breaking_sched_window` ON `breaking_news_schedule` (`starts_at`,`ends_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='activity_logs' AND INDEX_NAME='idx_activity_created';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_activity_created` ON `activity_logs` (`created_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='activity_logs' AND INDEX_NAME='idx_activity_entity';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_activity_entity` ON `activity_logs` (`entity_type`,`entity_id`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='activity_logs' AND INDEX_NAME='idx_activity_actor';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_activity_actor` ON `activity_logs` (`actor_user_id`,`created_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='advertisements' AND INDEX_NAME='idx_ads_serving';
SET @sql = IF(@exists=0, 'CREATE INDEX `idx_ads_serving` ON `advertisements` (`slot_id`,`status`,`starts_at`,`ends_at`,`deleted_at`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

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
-- 5. Drizzle Migration Tracking Table & Records (0000-0003)
--    Exact schema & SHA-256 digests matching drizzle/meta/_journal.json.
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `__drizzle_migrations` (
  `id` serial PRIMARY KEY,
  `hash` text NOT NULL,
  `created_at` bigint
);

INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
SELECT '451885b5b28d6a6f37348871cfb5c2e35e0fc5f4326018d60b382bacaa6fab52', 1796303659564 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `__drizzle_migrations` WHERE `hash` = '451885b5b28d6a6f37348871cfb5c2e35e0fc5f4326018d60b382bacaa6fab52' OR `created_at` = 1796303659564);

INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
SELECT '5d369f592c1f4564c74a50937e9ec418b60a5d4fdb373559b4847fb2e3d32350', 1796305437293 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `__drizzle_migrations` WHERE `hash` = '5d369f592c1f4564c74a50937e9ec418b60a5d4fdb373559b4847fb2e3d32350' OR `created_at` = 1796305437293);

INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
SELECT '56d778f80e74d620b461289805fa31338d49f78bde3985f335c8d8ae1f722f84', 1796310121475 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `__drizzle_migrations` WHERE `hash` = '56d778f80e74d620b461289805fa31338d49f78bde3985f335c8d8ae1f722f84' OR `created_at` = 1796310121475);

INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
SELECT '1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464', 1796330081879 FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `__drizzle_migrations` WHERE `hash` = '1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464' OR `created_at` = 1796330081879);

-- -----------------------------------------------------------------------------
-- 6. Post-Import Verification Summary (Expected: 40 / 80 / 37 / 22 / 4)
-- -----------------------------------------------------------------------------

SELECT
  DATABASE() AS active_db,
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME <> '__drizzle_migrations') AS app_table_count,
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='FOREIGN KEY') AS fk_count,
  (SELECT COUNT(DISTINCT CONCAT(TABLE_NAME,'.',INDEX_NAME)) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=1 AND INDEX_NAME LIKE 'idx_%') AS secondary_idx_count,
  (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0 AND INDEX_NAME LIKE 'uq_%') AS unique_constraint_count,
  (SELECT COUNT(*) FROM `__drizzle_migrations`) AS drizzle_migration_rows;
