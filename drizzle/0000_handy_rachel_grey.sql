CREATE TABLE `password_reset_tokens` (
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
--> statement-breakpoint
CREATE TABLE `permissions` (
	`id` char(36) NOT NULL,
	`code` varchar(64) NOT NULL,
	`module` varchar(40) NOT NULL,
	`description` varchar(255) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_permissions_code` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`role_id` char(36) NOT NULL,
	`permission_id` char(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_role_permissions` PRIMARY KEY(`role_id`,`permission_id`)
);
--> statement-breakpoint
CREATE TABLE `roles` (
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
--> statement-breakpoint
CREATE TABLE `sessions` (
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
--> statement-breakpoint
CREATE TABLE `user_roles` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`role_id` char(36) NOT NULL,
	`assigned_by` char(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `user_roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_user_roles_pair` UNIQUE(`user_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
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
--> statement-breakpoint
CREATE TABLE `media_assets` (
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
--> statement-breakpoint
CREATE TABLE `media_folders` (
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
--> statement-breakpoint
CREATE TABLE `media_metadata` (
	`media_id` char(36) NOT NULL,
	`variants_json` json,
	`exif_json` json,
	`page_count` int unsigned,
	`dominant_color` char(7),
	`processed_at` datetime(3),
	CONSTRAINT `media_metadata_media_id` PRIMARY KEY(`media_id`)
);
--> statement-breakpoint
CREATE TABLE `article_authors` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`user_id` char(36),
	`byline_name` varchar(120) NOT NULL,
	`author_role` enum('primary_author','co_author','bureau','editor') NOT NULL DEFAULT 'primary_author',
	`sort_order` tinyint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `article_authors_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `article_categories` (
	`article_id` char(36) NOT NULL,
	`category_id` char(36) NOT NULL,
	`subcategory_id` char(36),
	`is_primary` boolean NOT NULL DEFAULT false,
	CONSTRAINT `pk_article_categories` PRIMARY KEY(`article_id`,`category_id`)
);
--> statement-breakpoint
CREATE TABLE `article_images` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`media_id` char(36),
	`image_url` varchar(500) NOT NULL,
	`usage_type` enum('featured','inline','gallery') NOT NULL DEFAULT 'inline',
	`caption_override` varchar(255),
	`sort_order` tinyint unsigned NOT NULL DEFAULT 0,
	CONSTRAINT `article_images_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `article_revisions` (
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
--> statement-breakpoint
CREATE TABLE `article_sources` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`source_name` varchar(160) NOT NULL,
	`source_type` enum('sample','editorial','rss','ai','original','news_agency','curated') NOT NULL,
	`source_url` varchar(500),
	`attribution_text` varchar(255),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `article_sources_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `article_tags` (
	`article_id` char(36) NOT NULL,
	`tag_id` char(36) NOT NULL,
	CONSTRAINT `pk_article_tags` PRIMARY KEY(`article_id`,`tag_id`)
);
--> statement-breakpoint
CREATE TABLE `articles` (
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
--> statement-breakpoint
CREATE TABLE `categories` (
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
--> statement-breakpoint
CREATE TABLE `subcategories` (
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
--> statement-breakpoint
CREATE TABLE `tags` (
	`id` char(36) NOT NULL,
	`slug` varchar(120) NOT NULL,
	`name` varchar(120) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_tags_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `article_status_history` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`from_status` varchar(32) NOT NULL,
	`to_status` varchar(32) NOT NULL,
	`changed_by` char(36) NOT NULL,
	`reason` varchar(500),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `article_status_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `editorial_comments` (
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
--> statement-breakpoint
CREATE TABLE `editorial_reviews` (
	`id` char(36) NOT NULL,
	`article_id` char(36) NOT NULL,
	`reviewer_id` char(36) NOT NULL,
	`decision` enum('assigned','in_review','approved','revision_requested','rejected') NOT NULL,
	`notes` text,
	`checklist_json` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `editorial_reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `scheduled_publications` (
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
--> statement-breakpoint
CREATE TABLE `epaper_editions` (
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
--> statement-breakpoint
CREATE TABLE `epaper_pages` (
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
--> statement-breakpoint
CREATE TABLE `epaper_publication_history` (
	`id` char(36) NOT NULL,
	`edition_id` char(36) NOT NULL,
	`action` enum('created','pages_reordered','pdf_attached','published','unpublished','archived') NOT NULL,
	`actor_id` char(36) NOT NULL,
	`details_json` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `epaper_publication_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `breaking_news` (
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
--> statement-breakpoint
CREATE TABLE `breaking_news_schedule` (
	`id` char(36) NOT NULL,
	`breaking_news_id` char(36) NOT NULL,
	`starts_at` datetime(3) NOT NULL,
	`ends_at` datetime(3) NOT NULL,
	`auto_expire` boolean NOT NULL DEFAULT true,
	`created_by` char(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `breaking_news_schedule_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `activity_logs` (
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
--> statement-breakpoint
CREATE TABLE `advertisement_slots` (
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
--> statement-breakpoint
CREATE TABLE `advertisements` (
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
--> statement-breakpoint
CREATE TABLE `site_settings` (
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
--> statement-breakpoint
ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `password_reset_tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permission_id_permissions_id_fk` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_assigned_by_users_id_fk` FOREIGN KEY (`assigned_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_primary_role_id_roles_id_fk` FOREIGN KEY (`primary_role_id`) REFERENCES `roles`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_avatar_media_id_media_assets_id_fk` FOREIGN KEY (`avatar_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `media_assets` ADD CONSTRAINT `media_assets_folder_id_media_folders_id_fk` FOREIGN KEY (`folder_id`) REFERENCES `media_folders`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `media_assets` ADD CONSTRAINT `media_assets_uploaded_by_users_id_fk` FOREIGN KEY (`uploaded_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `media_folders` ADD CONSTRAINT `media_folders_parent_id_media_folders_id_fk` FOREIGN KEY (`parent_id`) REFERENCES `media_folders`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `media_folders` ADD CONSTRAINT `media_folders_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `media_metadata` ADD CONSTRAINT `media_metadata_media_id_media_assets_id_fk` FOREIGN KEY (`media_id`) REFERENCES `media_assets`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_authors` ADD CONSTRAINT `article_authors_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_authors` ADD CONSTRAINT `article_authors_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_categories` ADD CONSTRAINT `article_categories_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_categories` ADD CONSTRAINT `article_categories_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_categories` ADD CONSTRAINT `article_categories_subcategory_id_subcategories_id_fk` FOREIGN KEY (`subcategory_id`) REFERENCES `subcategories`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_images` ADD CONSTRAINT `article_images_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_images` ADD CONSTRAINT `article_images_media_id_media_assets_id_fk` FOREIGN KEY (`media_id`) REFERENCES `media_assets`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_revisions` ADD CONSTRAINT `article_revisions_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_revisions` ADD CONSTRAINT `article_revisions_edited_by_users_id_fk` FOREIGN KEY (`edited_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_sources` ADD CONSTRAINT `article_sources_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_tags` ADD CONSTRAINT `article_tags_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_tags` ADD CONSTRAINT `article_tags_tag_id_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `articles` ADD CONSTRAINT `articles_primary_category_id_categories_id_fk` FOREIGN KEY (`primary_category_id`) REFERENCES `categories`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `articles` ADD CONSTRAINT `articles_primary_subcategory_id_subcategories_id_fk` FOREIGN KEY (`primary_subcategory_id`) REFERENCES `subcategories`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `articles` ADD CONSTRAINT `articles_featured_media_id_media_assets_id_fk` FOREIGN KEY (`featured_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `articles` ADD CONSTRAINT `articles_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `articles` ADD CONSTRAINT `articles_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `articles` ADD CONSTRAINT `articles_published_by_users_id_fk` FOREIGN KEY (`published_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `subcategories` ADD CONSTRAINT `subcategories_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_status_history` ADD CONSTRAINT `article_status_history_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `article_status_history` ADD CONSTRAINT `article_status_history_changed_by_users_id_fk` FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editorial_comments` ADD CONSTRAINT `editorial_comments_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editorial_comments` ADD CONSTRAINT `editorial_comments_author_id_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editorial_comments` ADD CONSTRAINT `editorial_comments_parent_comment_id_editorial_comments_id_fk` FOREIGN KEY (`parent_comment_id`) REFERENCES `editorial_comments`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editorial_comments` ADD CONSTRAINT `editorial_comments_resolved_by_users_id_fk` FOREIGN KEY (`resolved_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editorial_reviews` ADD CONSTRAINT `editorial_reviews_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editorial_reviews` ADD CONSTRAINT `editorial_reviews_reviewer_id_users_id_fk` FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `scheduled_publications` ADD CONSTRAINT `scheduled_publications_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `scheduled_publications` ADD CONSTRAINT `scheduled_publications_scheduled_by_users_id_fk` FOREIGN KEY (`scheduled_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `epaper_editions` ADD CONSTRAINT `epaper_editions_cover_media_id_media_assets_id_fk` FOREIGN KEY (`cover_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `epaper_editions` ADD CONSTRAINT `epaper_editions_pdf_media_id_media_assets_id_fk` FOREIGN KEY (`pdf_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `epaper_editions` ADD CONSTRAINT `epaper_editions_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `epaper_editions` ADD CONSTRAINT `epaper_editions_published_by_users_id_fk` FOREIGN KEY (`published_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `epaper_pages` ADD CONSTRAINT `epaper_pages_edition_id_epaper_editions_id_fk` FOREIGN KEY (`edition_id`) REFERENCES `epaper_editions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `epaper_pages` ADD CONSTRAINT `epaper_pages_image_media_id_media_assets_id_fk` FOREIGN KEY (`image_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `epaper_pages` ADD CONSTRAINT `epaper_pages_thumbnail_media_id_media_assets_id_fk` FOREIGN KEY (`thumbnail_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `epaper_publication_history` ADD CONSTRAINT `epaper_publication_history_edition_id_epaper_editions_id_fk` FOREIGN KEY (`edition_id`) REFERENCES `epaper_editions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `epaper_publication_history` ADD CONSTRAINT `epaper_publication_history_actor_id_users_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `breaking_news` ADD CONSTRAINT `breaking_news_linked_article_id_articles_id_fk` FOREIGN KEY (`linked_article_id`) REFERENCES `articles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `breaking_news` ADD CONSTRAINT `breaking_news_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `breaking_news` ADD CONSTRAINT `breaking_news_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `breaking_news_schedule` ADD CONSTRAINT `breaking_news_schedule_breaking_news_id_breaking_news_id_fk` FOREIGN KEY (`breaking_news_id`) REFERENCES `breaking_news`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `breaking_news_schedule` ADD CONSTRAINT `breaking_news_schedule_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_actor_user_id_users_id_fk` FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advertisements` ADD CONSTRAINT `advertisements_slot_id_advertisement_slots_id_fk` FOREIGN KEY (`slot_id`) REFERENCES `advertisement_slots`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advertisements` ADD CONSTRAINT `advertisements_creative_media_id_media_assets_id_fk` FOREIGN KEY (`creative_media_id`) REFERENCES `media_assets`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `advertisements` ADD CONSTRAINT `advertisements_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `site_settings` ADD CONSTRAINT `site_settings_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_prt_user_expires` ON `password_reset_tokens` (`user_id`,`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_sessions_user_active` ON `sessions` (`user_id`,`revoked_at`,`expires_at`);--> statement-breakpoint
CREATE INDEX `idx_users_active_role` ON `users` (`is_active`,`primary_role_id`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `idx_media_kind_date` ON `media_assets` (`asset_kind`,`deleted_at`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_media_checksum` ON `media_assets` (`checksum_sha256`);--> statement-breakpoint
CREATE INDEX `idx_article_authors_article` ON `article_authors` (`article_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_article_authors_user` ON `article_authors` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_article_images_art` ON `article_images` (`article_id`,`usage_type`,`sort_order`);--> statement-breakpoint
CREATE INDEX `idx_article_sources_art` ON `article_sources` (`article_id`);--> statement-breakpoint
CREATE INDEX `idx_articles_pub_feed` ON `articles` (`workflow_status`,`published_at`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `idx_articles_cat_feed` ON `articles` (`primary_category_id`,`workflow_status`,`published_at`);--> statement-breakpoint
CREATE INDEX `idx_articles_flags` ON `articles` (`is_lead`,`is_top_story`,`is_breaking`,`is_trending`,`workflow_status`);--> statement-breakpoint
CREATE INDEX `idx_articles_author` ON `articles` (`created_by`,`workflow_status`);--> statement-breakpoint
CREATE INDEX `idx_categories_nav` ON `categories` (`is_enabled`,`show_in_nav`,`nav_order`);--> statement-breakpoint
CREATE INDEX `idx_status_history_art` ON `article_status_history` (`article_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_comments_article` ON `editorial_comments` (`article_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_reviews_article` ON `editorial_reviews` (`article_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_sched_pub_due` ON `scheduled_publications` (`job_status`,`scheduled_for`);--> statement-breakpoint
CREATE INDEX `idx_epaper_pub` ON `epaper_editions` (`status`,`publication_date`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `idx_epaper_hist_edition` ON `epaper_publication_history` (`edition_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_breaking_active` ON `breaking_news` (`is_active`,`priority`,`sort_order`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `idx_breaking_sched_window` ON `breaking_news_schedule` (`starts_at`,`ends_at`);--> statement-breakpoint
CREATE INDEX `idx_activity_created` ON `activity_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_activity_entity` ON `activity_logs` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_activity_actor` ON `activity_logs` (`actor_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_ads_serving` ON `advertisements` (`slot_id`,`status`,`starts_at`,`ends_at`,`deleted_at`);