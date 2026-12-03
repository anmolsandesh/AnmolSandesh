# Anmol Sandesh — Database Architecture, Schema & ER Diagram

---

## 1. Database & ORM Evaluation (Task 2)

### 1.1 MySQL / MariaDB vs PostgreSQL for Hostinger Business Web Hosting

| Evaluation Criterion | MySQL 8 / MariaDB 10.11+ (Hostinger Native) | PostgreSQL 16+ (External Managed) |
|---|---|---|
| **Hostinger Business Web Hosting Availability** | **Native & included** in Hostinger Business Web Hosting (`u812583413` Mumbai node); localhost/internal network socket with sub-millisecond latency | **Not natively supported** in Business Web Hosting hPanel; requires external provider (Neon, Supabase, RDS, or separate VPS) |
| **Operational Cost & Billing Simplicity** | **\$0 extra infrastructure cost** within current plan | Additional monthly managed DB fee + cross-cloud bandwidth overhead |
| **Hindi / Devanagari Unicode Support** | Full 4-byte UTF-8 (`utf8mb4` + `utf8mb4_unicode_ci` / `utf8mb4_0900_ai_ci`) stores all Devanagari characters, conjuncts, and matras accurately | Native `UTF8` with ICU collations; excellent Devanagari sorting & full-text extensions |
| **Full-Text Search (Hindi & English)** | Built-in `FULLTEXT` index with `ngram` parser (or boolean/natural-language search + `LIKE` prefix fallback for Devanagari) | Superior `tsvector` + `pg_trgm` trigram similarity |
| **JSON & Flexible Metadata** | Native `JSON` column type (MySQL 5.7+/8+ and MariaDB JSON alias) for `media_metadata` / `site_settings` | Native `JSONB` with GIN indexing |
| **Node.js 22 Runtime Fit** | Battle-tested `mysql2/promise` connection pooling inside Next.js App Router on Hostinger Node.js | Strong `pg` / `postgres.js` drivers, but extra TLS hop to external host increases TTFB |
| **Backup & Admin Tooling** | Native Hostinger automated backups + phpMyAdmin + CLI `mysqldump` | Requires external backup schedule and separate IAM/network firewalling |

### 1.2 Drizzle ORM vs Prisma

| Evaluation Criterion | Drizzle ORM (`drizzle-orm` + `mysql2`) | Prisma ORM (`@prisma/client`) |
|---|---|---|
| **Next.js 16 + Node.js 22 Footprint** | **Tiny (~50 KB runtime, pure TypeScript, zero Rust binary engine)** — ideal for Hostinger Node.js memory/disk quotas and fast cold starts | Requires native Rust Query Engine binary (~15–40 MB) matching Linux container ABI on Hostinger |
| **SQL Transparency & Query Tuning** | Explicit SQL-like builder with full control over `JOIN`s, composite indexes, `FOR UPDATE` locks, and MySQL `FULLTEXT` queries | Abstracted query engine; `FULLTEXT` or complex workflow locks often drop to `$queryRaw` |
| **Next.js 16 `cacheComponents` Compatibility** | Plain TypeScript modules returning serializable objects; zero runtime singleton magic bugs | Requires careful `globalThis` PrismaClient caching & `prisma generate` during every Hostinger build hook |
| **Type Safety & Validation Synergy** | Strong compile-time TypeScript inference matching `src/types/news.ts` & `src/types/admin.ts` + easy `drizzle-zod` interoperability | Strong generated types in `node_modules/.prisma/client` |
| **Schema Migrations** | SQL-first migrations via `drizzle-kit` (reviewable `.sql` files runnable directly via `mysql` CLI or CI) | Prisma Migrate (`.sql` migrations + shadow DB requirement that often fails on restricted shared MySQL users!) |

> **Shadow DB Warning on Shared Hosting:** Prisma Migrate requires `CREATE DATABASE` privileges for a shadow database during development/CI migration generation, which Hostinger Business Web Hosting restricts on shared MySQL users. Drizzle Kit generates deterministic SQL migrations without requiring shadow databases.

### 1.3 Final Architectural Recommendation

**Recommended Stack:** **Hostinger Native MySQL 8 / MariaDB (`utf8mb4` + `utf8mb4_unicode_ci`)** paired with **Drizzle ORM (`drizzle-orm/mysql2` + `mysql2/promise`)**.

**Rationale:**
1. Eliminates external DB latency and extra hosting spend by collocating DB & Node.js 22 inside Hostinger's Mumbai datacenter.
2. Zero-binary ORM footprint avoids ABI/build failures during Hostinger deployment and respects shared Node.js RAM limits.
3. SQL-first migrations deploy reliably under single-database Hostinger user grants.
4. Direct TypeScript typing aligns cleanly with existing repository interfaces in `src/types/news.ts` and `src/types/admin.ts`.
5. **Clean Portability:** Using the repository interfaces (`NewsCmsRepository`, `EpaperCmsRepository`, etc.), migrating to PostgreSQL later requires rewriting only the Drizzle dialect adapter, zero UI changes.

---

## 2. Database Conventions & Encoding Rules (Task 3)

- **Engine & Charset:** `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci` on **every** table to guarantee full Unicode support for Hindi/Devanagari script and emojis.
- **Primary Keys:**
  - Core entities use `id CHAR(36) PRIMARY KEY` (application-generated UUIDv7 for chronological B-tree locality, zero enumeration leak in URLs/APIs).
  - High-volume immutable append logs (`activity_logs`, `article_status_history`, `epaper_publication_history`, `editorial_reviews`) may use `id CHAR(36)` (or `BIGINT UNSIGNED AUTO_INCREMENT` where strict sequence ordering is desired; documented per table below).
- **Timestamps:** `TIMESTAMP(3)` / `DATETIME(3)` stored strictly in **UTC** at database level and formatted to `Asia/Kolkata` (`+05:30`) in presentation/DTO layers.
- **Soft Deletion & Archival Policy:**
  - **Content & Master Entities** (`users`, `categories`, `articles`, `media_assets`, `epaper_editions`, `advertisements`) use `deleted_at DATETIME(3) NULL` (soft delete) and explicit status flags (`is_active`, `status = 'archived'`) so published history, links, and foreign-key audit trails never orphan.
  - **Immutable History / Compliance Tables** (`activity_logs`, `article_revisions`, `article_status_history`, `epaper_publication_history`) are **append-only** and never hard-deleted via application routes.
  - **Ephemeral Security Tokens** (`sessions`, `password_reset_tokens`) expire via `expires_at` and are pruned safely by scheduled cleanup jobs.
- **Sample vs Production Isolation:** Content tables (`articles`, `epaper_editions`, `breaking_news`, `media_assets`, `categories`) carry `is_sample TINYINT(1) NOT NULL DEFAULT 0` so development/demo seeds stay isolated from live newsroom reporting (see `docs/Migrations.md`).

---

## 3. Complete Normalized Relational Schema (33 Tables)

### 3.1 Users & Security (7 Tables)

1. **`users`**
   - `id CHAR(36) PK`
   - `name VARCHAR(120) NOT NULL`
   - `email VARCHAR(191) NOT NULL UNIQUE`
   - `password_hash VARCHAR(255) NOT NULL` (Argon2id or scrypt PHC string; never plaintext)
   - `primary_role_id CHAR(36) NOT NULL FK -> roles.id`
   - `avatar_media_id CHAR(36) NULL FK -> media_assets.id ON DELETE SET NULL`
   - `designation VARCHAR(120) NULL` (e.g. "वरिष्ठ संवाददाता (भोपाल)")
   - `bio TEXT NULL`
   - `is_active TINYINT(1) NOT NULL DEFAULT 1`
   - `failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0`
   - `locked_until DATETIME(3) NULL`
   - `last_login_at DATETIME(3) NULL`
   - `password_changed_at DATETIME(3) NULL`
   - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`, `deleted_at DATETIME(3) NULL`
   - **Indexes:** `uq_users_email(email)`, `idx_users_active_role(is_active, primary_role_id, deleted_at)`.

2. **`roles`**
   - `id CHAR(36) PK`
   - `slug VARCHAR(40) NOT NULL UNIQUE` (`super_admin`, `administrator`, `editor`, `sub_editor`, `reporter`, `content_writer`, `epaper_manager`)
   - `label_hi VARCHAR(80) NOT NULL`
   - `label_en VARCHAR(80) NOT NULL`
   - `description VARCHAR(255) NOT NULL`
   - `hierarchy_rank TINYINT UNSIGNED NOT NULL`
   - `is_system TINYINT(1) NOT NULL DEFAULT 1`
   - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`

3. **`permissions`**
   - `id CHAR(36) PK`
   - `code VARCHAR(64) NOT NULL UNIQUE` (exact match to `AdminPermission`, e.g. `news:publish`, `epaper:manage`)
   - `module VARCHAR(40) NOT NULL` (`dashboard`, `news`, `categories`, `media`, `epaper`, `breaking`, `users`, `activity`, `settings`)
   - `description VARCHAR(255) NOT NULL`
   - `created_at DATETIME(3) NOT NULL`

4. **`user_roles`** (supports primary + optional secondary/desk roles cleanly)
   - `id CHAR(36) PK`
   - `user_id CHAR(36) NOT NULL FK -> users.id ON DELETE CASCADE`
   - `role_id CHAR(36) NOT NULL FK -> roles.id ON DELETE RESTRICT`
   - `assigned_by CHAR(36) NULL FK -> users.id ON DELETE SET NULL`
   - `created_at DATETIME(3) NOT NULL`
   - **Constraints/Indexes:** `uq_user_roles_pair(user_id, role_id)`.

5. **`role_permissions`**
   - `role_id CHAR(36) NOT NULL FK -> roles.id ON DELETE CASCADE`
   - `permission_id CHAR(36) NOT NULL FK -> permissions.id ON DELETE CASCADE`
   - `created_at DATETIME(3) NOT NULL`
   - **Composite PK:** `(role_id, permission_id)`.

6. **`sessions`**
   - `id CHAR(36) PK`
   - `user_id CHAR(36) NOT NULL FK -> users.id ON DELETE CASCADE`
   - `token_hash CHAR(64) NOT NULL UNIQUE` (SHA-256 hex of 256-bit random session secret stored in cookie)
   - `ip_address VARCHAR(45) NULL`
   - `user_agent VARCHAR(512) NULL`
   - `expires_at DATETIME(3) NOT NULL`
   - `revoked_at DATETIME(3) NULL`
   - `last_seen_at DATETIME(3) NOT NULL`
   - `created_at DATETIME(3) NOT NULL`
   - **Indexes:** `uq_sessions_token_hash(token_hash)`, `idx_sessions_user_active(user_id, revoked_at, expires_at)`.

7. **`password_reset_tokens`**
   - `id CHAR(36) PK`
   - `user_id CHAR(36) NOT NULL FK -> users.id ON DELETE CASCADE`
   - `token_hash CHAR(64) NOT NULL UNIQUE`
   - `requested_ip VARCHAR(45) NULL`
   - `expires_at DATETIME(3) NOT NULL`
   - `used_at DATETIME(3) NULL`
   - `created_at DATETIME(3) NOT NULL`
   - **Indexes:** `idx_prt_user_expires(user_id, expires_at)`.

---

### 3.2 News Content (10 Tables)

8. **`categories`**
   - `id CHAR(36) PK`
   - `slug VARCHAR(64) NOT NULL UNIQUE`
   - `name_hi VARCHAR(80) NOT NULL`
   - `name_en VARCHAR(80) NOT NULL`
   - `href VARCHAR(128) NOT NULL`
   - `description VARCHAR(500) NOT NULL`
   - `accent_color VARCHAR(16) NULL`
   - `nav_order INT UNSIGNED NOT NULL DEFAULT 0`
   - `show_in_nav TINYINT(1) NOT NULL DEFAULT 1`
   - `is_enabled TINYINT(1) NOT NULL DEFAULT 1`
   - `is_sample TINYINT(1) NOT NULL DEFAULT 0`
   - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`, `deleted_at DATETIME(3) NULL`
   - **Indexes:** `idx_categories_nav(is_enabled, show_in_nav, nav_order)`.

9. **`subcategories`**
   - `id CHAR(36) PK`
   - `category_id CHAR(36) NOT NULL FK -> categories.id ON DELETE RESTRICT`
   - `slug VARCHAR(64) NOT NULL`
   - `name_hi VARCHAR(80) NOT NULL`
   - `name_en VARCHAR(80) NOT NULL`
   - `kind ENUM('topic','district','beat') NOT NULL DEFAULT 'topic'` (supports `MP_DISTRICTS` like भोपाल, इंदौर cleanly!)
   - `sort_order INT UNSIGNED NOT NULL DEFAULT 0`
   - `is_enabled TINYINT(1) NOT NULL DEFAULT 1`
   - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`, `deleted_at DATETIME(3) NULL`
   - **Constraints/Indexes:** `uq_subcategories_cat_slug(category_id, slug)`.

10. **`articles`**
    - `id CHAR(36) PK`
    - `slug VARCHAR(191) NOT NULL UNIQUE`
    - `title VARCHAR(255) NOT NULL`
    - `short_title VARCHAR(180) NULL`
    - `summary TEXT NOT NULL`
    - `content MEDIUMTEXT NOT NULL` (normalized HTML/rich-text paragraphs; projected to `content: string[]` in DTO or structured blocks)
    - `primary_category_id CHAR(36) NOT NULL FK -> categories.id ON DELETE RESTRICT`
    - `primary_subcategory_id CHAR(36) NULL FK -> subcategories.id ON DELETE SET NULL`
    - `district VARCHAR(80) NULL`
    - `featured_media_id CHAR(36) NULL FK -> media_assets.id ON DELETE SET NULL`
    - `workflow_status ENUM('draft','submitted','in_review','approved','scheduled','published','rejected','revision_requested','archived') NOT NULL DEFAULT 'draft'`
    - `source_type ENUM('original','editorial','news_agency','curated','sample') NOT NULL DEFAULT 'original'`
    - `read_time_minutes TINYINT UNSIGNED NOT NULL DEFAULT 3`
    - `is_featured TINYINT(1) NOT NULL DEFAULT 0`
    - `is_breaking TINYINT(1) NOT NULL DEFAULT 0`
    - `is_trending TINYINT(1) NOT NULL DEFAULT 0`
    - `is_sample TINYINT(1) NOT NULL DEFAULT 0`
    - `location VARCHAR(120) NULL`
    - `seo_title VARCHAR(180) NULL`
    - `seo_description VARCHAR(320) NULL`
    - `canonical_url VARCHAR(255) NULL`
    - `view_count BIGINT UNSIGNED NOT NULL DEFAULT 0`
    - `created_by CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `updated_by CHAR(36) NULL FK -> users.id ON DELETE SET NULL`
    - `published_by CHAR(36) NULL FK -> users.id ON DELETE SET NULL`
    - `published_at DATETIME(3) NULL`
    - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`, `deleted_at DATETIME(3) NULL`
    - **Indexes:** `uq_articles_slug(slug)`, `idx_articles_pub_feed(workflow_status, published_at, deleted_at)`, `idx_articles_cat_feed(primary_category_id, workflow_status, published_at)`, `idx_articles_flags(is_featured, is_breaking, is_trending, workflow_status)`, `idx_articles_author(created_by, workflow_status)`, `FULLTEXT KEY ft_articles_search (title, summary, content)`.

11. **`article_revisions`** (immutable edit snapshots)
    - `id CHAR(36) PK`
    - `article_id CHAR(36) NOT NULL FK -> articles.id ON DELETE CASCADE`
    - `revision_number INT UNSIGNED NOT NULL`
    - `title VARCHAR(255) NOT NULL`
    - `summary TEXT NOT NULL`
    - `content MEDIUMTEXT NOT NULL`
    - `seo_title VARCHAR(180) NULL`
    - `seo_description VARCHAR(320) NULL`
    - `change_note VARCHAR(255) NULL`
    - `edited_by CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `created_at DATETIME(3) NOT NULL`
    - **Constraints/Indexes:** `uq_article_revision_num(article_id, revision_number)`.

12. **`article_authors`** (supports single or multi-byline reporting + custom desk byline)
    - `id CHAR(36) PK`
    - `article_id CHAR(36) NOT NULL FK -> articles.id ON DELETE CASCADE`
    - `user_id CHAR(36) NULL FK -> users.id ON DELETE SET NULL`
    - `byline_name VARCHAR(120) NOT NULL`
    - `author_role ENUM('primary_author','co_author','bureau','editor') NOT NULL DEFAULT 'primary_author'`
    - `sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0`
    - **Constraints/Indexes:** `idx_article_authors_article(article_id, sort_order)`, `idx_article_authors_user(user_id)`.

13. **`article_categories`** (cross-desk / multi-category placement alongside `primary_category_id`)
    - `article_id CHAR(36) NOT NULL FK -> articles.id ON DELETE CASCADE`
    - `category_id CHAR(36) NOT NULL FK -> categories.id ON DELETE RESTRICT`
    - `subcategory_id CHAR(36) NULL FK -> subcategories.id ON DELETE SET NULL`
    - `is_primary TINYINT(1) NOT NULL DEFAULT 0`
    - **Composite PK:** `(article_id, category_id)`.

14. **`tags`**
    - `id CHAR(36) PK`
    - `slug VARCHAR(96) NOT NULL UNIQUE`
    - `name VARCHAR(96) NOT NULL`
    - `created_at DATETIME(3) NOT NULL`

15. **`article_tags`**
    - `article_id CHAR(36) NOT NULL FK -> articles.id ON DELETE CASCADE`
    - `tag_id CHAR(36) NOT NULL FK -> tags.id ON DELETE CASCADE`
    - **Composite PK:** `(article_id, tag_id)`.

16. **`article_sources`** (citation & news agency attribution tracking)
    - `id CHAR(36) PK`
    - `article_id CHAR(36) NOT NULL FK -> articles.id ON DELETE CASCADE`
    - `source_name VARCHAR(160) NOT NULL`
    - `source_type ENUM('original','editorial','news_agency','curated','sample') NOT NULL`
    - `source_url VARCHAR(500) NULL`
    - `attribution_text VARCHAR(255) NULL`
    - `created_at DATETIME(3) NOT NULL`

17. **`article_images`** (gallery / inline / hero image mapping to media library)
    - `id CHAR(36) PK`
    - `article_id CHAR(36) NOT NULL FK -> articles.id ON DELETE CASCADE`
    - `media_id CHAR(36) NOT NULL FK -> media_assets.id ON DELETE RESTRICT`
    - `usage_type ENUM('featured','inline','gallery') NOT NULL DEFAULT 'inline'`
    - `caption_override VARCHAR(255) NULL`
    - `sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0`
    - **Indexes:** `idx_article_images_art(article_id, usage_type, sort_order)`.

---

### 3.3 Editorial Workflow (4 Tables)

18. **`editorial_reviews`**
    - `id CHAR(36) PK`
    - `article_id CHAR(36) NOT NULL FK -> articles.id ON DELETE CASCADE`
    - `reviewer_id CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `decision ENUM('assigned','in_review','approved','revision_requested','rejected') NOT NULL`
    - `notes TEXT NULL`
    - `checklist_json JSON NULL` (headline check, attribution check, SEO check)
    - `created_at DATETIME(3) NOT NULL`
    - **Indexes:** `idx_reviews_article(article_id, created_at)`.

19. **`editorial_comments`** (internal threaded desk feedback; never exposed on public endpoints)
    - `id CHAR(36) PK`
    - `article_id CHAR(36) NOT NULL FK -> articles.id ON DELETE CASCADE`
    - `author_id CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `parent_comment_id CHAR(36) NULL FK -> editorial_comments.id ON DELETE SET NULL`
    - `body TEXT NOT NULL`
    - `is_resolved TINYINT(1) NOT NULL DEFAULT 0`
    - `resolved_by CHAR(36) NULL FK -> users.id ON DELETE SET NULL`
    - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`
    - **Indexes:** `idx_comments_article(article_id, created_at)`.

20. **`article_status_history`** (immutable workflow state transition ledger)
    - `id CHAR(36) PK`
    - `article_id CHAR(36) NOT NULL FK -> articles.id ON DELETE CASCADE`
    - `from_status VARCHAR(32) NOT NULL`
    - `to_status VARCHAR(32) NOT NULL`
    - `changed_by CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `reason VARCHAR(500) NULL`
    - `created_at DATETIME(3) NOT NULL`
    - **Indexes:** `idx_status_history_art(article_id, created_at)`.

21. **`scheduled_publications`**
    - `id CHAR(36) PK`
    - `article_id CHAR(36) NOT NULL UNIQUE FK -> articles.id ON DELETE CASCADE`
    - `scheduled_for DATETIME(3) NOT NULL`
    - `scheduled_by CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `job_status ENUM('pending','published','cancelled','failed') NOT NULL DEFAULT 'pending'`
    - `executed_at DATETIME(3) NULL`
    - `error_message VARCHAR(500) NULL`
    - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`
    - **Indexes:** `idx_sched_pub_due(job_status, scheduled_for)`.

---

### 3.4 Media Library (3 Tables)

22. **`media_folders`**
    - `id CHAR(36) PK`
    - `parent_id CHAR(36) NULL FK -> media_folders.id ON DELETE RESTRICT`
    - `name VARCHAR(100) NOT NULL`
    - `slug VARCHAR(120) NOT NULL UNIQUE`
    - `created_by CHAR(36) NULL FK -> users.id ON DELETE SET NULL`
    - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`

23. **`media_assets`**
    - `id CHAR(36) PK`
    - `folder_id CHAR(36) NULL FK -> media_folders.id ON DELETE SET NULL`
    - `file_name VARCHAR(255) NOT NULL`
    - `storage_driver ENUM('local_disk','s3','r2','cloudinary') NOT NULL DEFAULT 'local_disk'`
    - `storage_key VARCHAR(500) NOT NULL UNIQUE`
    - `public_url VARCHAR(500) NOT NULL`
    - `mime_type VARCHAR(100) NOT NULL`
    - `asset_kind ENUM('image','pdf','video','document') NOT NULL`
    - `size_bytes BIGINT UNSIGNED NOT NULL`
    - `width INT UNSIGNED NULL`
    - `height INT UNSIGNED NULL`
    - `checksum_sha256 CHAR(64) NOT NULL`
    - `title VARCHAR(200) NOT NULL`
    - `alt_text VARCHAR(255) NOT NULL`
    - `caption VARCHAR(500) NULL`
    - `credit VARCHAR(160) NULL`
    - `uploaded_by CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `is_sample TINYINT(1) NOT NULL DEFAULT 0`
    - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`, `deleted_at DATETIME(3) NULL`
    - **Indexes:** `idx_media_kind_date(asset_kind, deleted_at, created_at)`, `idx_media_checksum(checksum_sha256)`.

24. **`media_metadata`** (EXIF / PDF page count / optimized responsive variant URLs)
    - `media_id CHAR(36) PK FK -> media_assets.id ON DELETE CASCADE`
    - `variants_json JSON NULL` (e.g. `{"webp_sm": "...", "webp_lg": "...", "thumb": "..."}`)
    - `exif_json JSON NULL`
    - `page_count INT UNSIGNED NULL`
    - `dominant_color CHAR(7) NULL`
    - `processed_at DATETIME(3) NULL`

---

### 3.5 Digital E-Paper (3 Tables)

25. **`epaper_editions`**
    - `id CHAR(36) PK`
    - `publication_date DATE NOT NULL` (ISO `YYYY-MM-DD`, indexed for `/epaper/[date]`)
    - `city_edition VARCHAR(80) NOT NULL DEFAULT 'भोपाल'`
    - `edition_name VARCHAR(160) NOT NULL`
    - `edition_number VARCHAR(64) NULL`
    - `date_label VARCHAR(120) NOT NULL`
    - `page_count SMALLINT UNSIGNED NOT NULL DEFAULT 0`
    - `cover_media_id CHAR(36) NULL FK -> media_assets.id ON DELETE SET NULL`
    - `cover_url VARCHAR(500) NULL`
    - `pdf_media_id CHAR(36) NULL FK -> media_assets.id ON DELETE SET NULL`
    - `pdf_url VARCHAR(500) NULL`
    - `allow_download TINYINT(1) NOT NULL DEFAULT 1`
    - `status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft'`
    - `highlights_json JSON NULL`
    - `editions_available_json JSON NULL`
    - `is_sample TINYINT(1) NOT NULL DEFAULT 0`
    - `created_by CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `published_by CHAR(36) NULL FK -> users.id ON DELETE SET NULL`
    - `published_at DATETIME(3) NULL`
    - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`, `deleted_at DATETIME(3) NULL`
    - **Constraints/Indexes:** `uq_epaper_date_city(publication_date, city_edition)`, `idx_epaper_pub(status, publication_date, deleted_at)`.

26. **`epaper_pages`**
    - `id CHAR(36) PK`
    - `edition_id CHAR(36) NOT NULL FK -> epaper_editions.id ON DELETE CASCADE`
    - `page_number SMALLINT UNSIGNED NOT NULL`
    - `title VARCHAR(180) NOT NULL`
    - `section_label VARCHAR(80) NOT NULL`
    - `image_media_id CHAR(36) NULL FK -> media_assets.id ON DELETE SET NULL`
    - `thumbnail_media_id CHAR(36) NULL FK -> media_assets.id ON DELETE SET NULL`
    - `image_url VARCHAR(500) NOT NULL`
    - `thumbnail_url VARCHAR(500) NOT NULL`
    - `width INT UNSIGNED NOT NULL`
    - `height INT UNSIGNED NOT NULL`
    - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`
    - **Constraints/Indexes:** `uq_epaper_page_order(edition_id, page_number)`.

27. **`epaper_publication_history`**
    - `id CHAR(36) PK`
    - `edition_id CHAR(36) NOT NULL FK -> epaper_editions.id ON DELETE CASCADE`
    - `action ENUM('created','pages_reordered','pdf_attached','published','unpublished','archived') NOT NULL`
    - `actor_id CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `details_json JSON NULL`
    - `created_at DATETIME(3) NOT NULL`
    - **Indexes:** `idx_epaper_hist_edition(edition_id, created_at)`.

---

### 3.6 Breaking News (2 Tables)

28. **`breaking_news`**
    - `id CHAR(36) PK`
    - `headline VARCHAR(280) NOT NULL`
    - `href VARCHAR(255) NOT NULL`
    - `linked_article_id CHAR(36) NULL FK -> articles.id ON DELETE SET NULL`
    - `category_label VARCHAR(80) NULL`
    - `priority SMALLINT UNSIGNED NOT NULL DEFAULT 1`
    - `is_active TINYINT(1) NOT NULL DEFAULT 1`
    - `is_sample TINYINT(1) NOT NULL DEFAULT 0`
    - `created_by CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `updated_by CHAR(36) NULL FK -> users.id ON DELETE SET NULL`
    - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`, `deleted_at DATETIME(3) NULL`
    - **Indexes:** `idx_breaking_active(is_active, priority, deleted_at)`.

29. **`breaking_news_schedule`**
    - `id CHAR(36) PK`
    - `breaking_news_id CHAR(36) NOT NULL FK -> breaking_news.id ON DELETE CASCADE`
    - `starts_at DATETIME(3) NOT NULL`
    - `ends_at DATETIME(3) NOT NULL`
    - `auto_expire TINYINT(1) NOT NULL DEFAULT 1`
    - `created_by CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `created_at DATETIME(3) NOT NULL`
    - **Indexes:** `idx_breaking_sched_window(starts_at, ends_at)`.

---

### 3.7 Administration & Monetization (4 Tables)

30. **`activity_logs`** (immutable audit stream)
    - `id CHAR(36) PK`
    - `actor_user_id CHAR(36) NULL FK -> users.id ON DELETE SET NULL`
    - `actor_name VARCHAR(120) NOT NULL`
    - `actor_role_slug VARCHAR(40) NOT NULL`
    - `action VARCHAR(120) NOT NULL` (e.g. `news.publish`, `auth.login.failed`, `users.role.changed`)
    - `entity_type ENUM('news','category','media','epaper','breaking','user','settings','auth') NOT NULL`
    - `entity_id CHAR(36) NULL`
    - `entity_label VARCHAR(255) NOT NULL`
    - `details VARCHAR(500) NULL`
    - `ip_address VARCHAR(45) NULL`
    - `user_agent VARCHAR(255) NULL`
    - `metadata_json JSON NULL`
    - `created_at DATETIME(3) NOT NULL`
    - **Indexes:** `idx_activity_created(created_at)`, `idx_activity_entity(entity_type, entity_id)`, `idx_activity_actor(actor_user_id, created_at)`.

31. **`site_settings`**
    - `id CHAR(36) PK`
    - `setting_key VARCHAR(80) NOT NULL UNIQUE` (`site_general`, `breaking_config`, `epaper_config`, `ad_config`)
    - `site_name VARCHAR(160) NOT NULL`
    - `tagline VARCHAR(255) NOT NULL`
    - `contact_email VARCHAR(191) NOT NULL`
    - `editorial_desk_phone VARCHAR(40) NOT NULL`
    - `breaking_ticker_enabled TINYINT(1) NOT NULL DEFAULT 1`
    - `epaper_download_default TINYINT(1) NOT NULL DEFAULT 1`
    - `default_seo_title VARCHAR(180) NOT NULL`
    - `default_seo_description VARCHAR(320) NOT NULL`
    - `ad_slots_enabled TINYINT(1) NOT NULL DEFAULT 1`
    - `extra_config_json JSON NULL`
    - `updated_by CHAR(36) NULL FK -> users.id ON DELETE SET NULL`
    - `updated_at DATETIME(3) NOT NULL`

32. **`advertisement_slots`** (aligns with `src/components/news/AdSlot.tsx`)
    - `id CHAR(36) PK`
    - `slot_key VARCHAR(64) NOT NULL UNIQUE` (`header-leaderboard`, `sidebar-rect`, `in-article-banner`, `epaper-footer`)
    - `name VARCHAR(120) NOT NULL`
    - `placement VARCHAR(80) NOT NULL`
    - `width_px SMALLINT UNSIGNED NOT NULL`
    - `height_px SMALLINT UNSIGNED NOT NULL`
    - `is_enabled TINYINT(1) NOT NULL DEFAULT 1`
    - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`

33. **`advertisements`**
    - `id CHAR(36) PK`
    - `slot_id CHAR(36) NOT NULL FK -> advertisement_slots.id ON DELETE RESTRICT`
    - `campaign_name VARCHAR(160) NOT NULL`
    - `advertiser_name VARCHAR(160) NOT NULL`
    - `creative_media_id CHAR(36) NULL FK -> media_assets.id ON DELETE SET NULL`
    - `creative_url VARCHAR(500) NULL`
    - `target_url VARCHAR(500) NOT NULL`
    - `alt_text VARCHAR(200) NOT NULL`
    - `starts_at DATETIME(3) NOT NULL`
    - `ends_at DATETIME(3) NOT NULL`
    - `status ENUM('draft','active','paused','ended') NOT NULL DEFAULT 'draft'`
    - `impression_count BIGINT UNSIGNED NOT NULL DEFAULT 0`
    - `click_count BIGINT UNSIGNED NOT NULL DEFAULT 0`
    - `created_by CHAR(36) NOT NULL FK -> users.id ON DELETE RESTRICT`
    - `created_at DATETIME(3) NOT NULL`, `updated_at DATETIME(3) NOT NULL`, `deleted_at DATETIME(3) NULL`
    - **Indexes:** `idx_ads_serving(slot_id, status, starts_at, ends_at, deleted_at)`.

---

## 4. Entity Relationship Diagram (Task 4)

```mermaid
erDiagram
    roles ||--o{ users : "primary_role_id"
    users ||--o{ user_roles : "has"
    roles ||--o{ user_roles : "assigned_to"
    roles ||--o{ role_permissions : "grants"
    permissions ||--o{ role_permissions : "included_in"
    users ||--o{ sessions : "authenticates"
    users ||--o{ password_reset_tokens : "resets"

    users ||--o{ articles : "authors_or_publishes"
    categories ||--o{ subcategories : "contains"
    categories ||--o{ articles : "primary_category"
    subcategories ||--o{ articles : "primary_subcategory"

    articles ||--o{ article_revisions : "versions"
    articles ||--o{ article_authors : "credits"
    users ||--o{ article_authors : "bylines"
    articles ||--o{ article_categories : "mapped_to"
    categories ||--o{ article_categories : "lists"
    articles ||--o{ article_tags : "tagged"
    tags ||--o{ article_tags : "labels"
    articles ||--o{ article_sources : "cites"
    articles ||--o{ article_images : "embeds"
    media_assets ||--o{ article_images : "referenced_by"

    articles ||--o{ editorial_reviews : "reviewed_in"
    users ||--o{ editorial_reviews : "reviews"
    articles ||--o{ editorial_comments : "discussed_in"
    users ||--o{ editorial_comments : "comments"
    articles ||--o{ article_status_history : "transitions"
    articles ||--o| scheduled_publications : "scheduled_for"

    media_folders ||--o{ media_folders : "parent_folder"
    media_folders ||--o{ media_assets : "organizes"
    users ||--o{ media_assets : "uploads"
    media_assets ||--|| media_metadata : "extracts"

    users ||--o{ epaper_editions : "manages"
    media_assets ||--o{ epaper_editions : "cover_and_pdf"
    epaper_editions ||--o{ epaper_pages : "comprises"
    media_assets ||--o{ epaper_pages : "page_images"
    epaper_editions ||--o{ epaper_publication_history : "audits"

    articles ||--o{ breaking_news : "promotes"
    breaking_news ||--o{ breaking_news_schedule : "timed_by"

    users ||--o{ activity_logs : "records"
    users ||--o{ site_settings : "updates"
    advertisement_slots ||--o{ advertisements : "displays"
    media_assets ||--o{ advertisements : "creative_for"
```


---

## 5. Phase 6A Implementation Status & Local Setup Guide

### 5.1 Implemented Drizzle Modules (`src/db/`)
All **33 relational tables** from Section 3 are implemented modularly under `src/db/schema/`:
- [src/db/schema/security.ts](file:///d:/AnmolSandesh-main/src/db/schema/security.ts) (`roles`, `permissions`, `users`, `user_roles`, `role_permissions`, `sessions`, `password_reset_tokens`)
- [src/db/schema/media.ts](file:///d:/AnmolSandesh-main/src/db/schema/media.ts) (`media_folders`, `media_assets`, `media_metadata`)
- [src/db/schema/news.ts](file:///d:/AnmolSandesh-main/src/db/schema/news.ts) (`categories`, `subcategories`, `articles`, `article_revisions`, `article_authors`, `article_categories`, `tags`, `article_tags`, `article_sources`, `article_images`)
- [src/db/schema/workflow.ts](file:///d:/AnmolSandesh-main/src/db/schema/workflow.ts) (`editorial_reviews`, `editorial_comments`, `article_status_history`, `scheduled_publications`)
- [src/db/schema/epaper.ts](file:///d:/AnmolSandesh-main/src/db/schema/epaper.ts) (`epaper_editions`, `epaper_pages`, `epaper_publication_history`)
- [src/db/schema/breaking.ts](file:///d:/AnmolSandesh-main/src/db/schema/breaking.ts) (`breaking_news`, `breaking_news_schedule`)
- [src/db/schema/admin.ts](file:///d:/AnmolSandesh-main/src/db/schema/admin.ts) (`activity_logs`, `site_settings`, `advertisement_slots`, `advertisements`)
- [src/db/schema/relations.ts](file:///d:/AnmolSandesh-main/src/db/schema/relations.ts) & [src/db/schema/index.ts](file:///d:/AnmolSandesh-main/src/db/schema/index.ts)

**Pool & Config Modules:**
- [src/db/config.ts](file:///d:/AnmolSandesh-main/src/db/config.ts) — Environment parsing (`DATABASE_URL`, `DB_POOL_LIMIT`, `DATA_SOURCE_MODE`, `INCLUDE_SAMPLE_CONTENT`, `SEED_SAMPLE_DATA`).
- [src/db/client.ts](file:///d:/AnmolSandesh-main/src/db/client.ts) — Global singleton `mysql2/promise` pool (`connectionLimit` default `10`, `charset: 'utf8mb4'`, `timezone: 'Z'`) safe for Hostinger Node.js 22 and Next.js HMR.
- [src/db/index.ts](file:///d:/AnmolSandesh-main/src/db/index.ts) — Server-only Next.js barrel (`import "server-only"`).
- [src/db/health.ts](file:///d:/AnmolSandesh-main/src/db/health.ts) & [src/app/api/health/db/route.ts](file:///d:/AnmolSandesh-main/src/app/api/health/db/route.ts) — Sanitized `SELECT 1` connectivity check (`403` restricted in production unless `x-health-token` matches `HEALTH_CHECK_TOKEN`).

### 5.2 Local Development Setup Guide

1. **Install Dependencies:**
   ```bash
   npm install
   ```
   Core DB packages in `package.json`: `drizzle-orm`, `mysql2`, `server-only`, plus dev tools `drizzle-kit` and `tsx`.

2. **Create a Local MySQL 8 / MariaDB Database:**
   ```sql
   CREATE DATABASE anmol_sandesh_dev
     CHARACTER SET utf8mb4
     COLLATE utf8mb4_unicode_ci;
   ```
   (Grant privileges to a local non-root developer user for `anmol_sandesh_dev` only.)

3. **Configure Local Environment Variables:**
   Copy `.env.example` to `.env.local` (already gitignored via `.env*`) and fill local values:
   - `DATABASE_URL="mysql://<user>:<password>@127.0.0.1:3306/anmol_sandesh_dev"`
   - `DB_POOL_LIMIT="10"`
   - `DATA_SOURCE_MODE="mysql"` (or keep `"mock"` while working UI-only)
   - `INCLUDE_SAMPLE_CONTENT="true"`
   - `SEED_SAMPLE_DATA="true"`

4. **Verify Connectivity, Apply Migrations & Seed:**
   ```bash
   npm run db:health
   npm run db:migrate
   npm run db:seed
   ```

5. **Connection Troubleshooting:**
   - `NOT_CONFIGURED`: Ensure `.env.local` exists and `DATABASE_URL` begins with `mysql://`.
   - `ECONNREFUSED`: Start local MySQL/MariaDB service and confirm host/port (`127.0.0.1:3306`).
   - `ER_ACCESS_DENIED_ERROR`: Re-verify local DB username/password and `%`/`localhost` grant; if password has special characters (`@`, `#`, `/`, `:`), URL-encode them inside `DATABASE_URL`.
   - `ER_BAD_DB_ERROR`: Run the `CREATE DATABASE anmol_sandesh_dev ...` SQL above first.


### 5.3 Phase 6C Additive Migration (`drizzle/0001_warm_baron_zemo.sql`)
- Added nullable `image_url VARCHAR(500)` column to `categories` supporting category cover images cleanly without destructive SQL.
- All Phase 6C CMS repository queries in [cms-backend-mysql.ts](file:///d:/AnmolSandesh-main/src/lib/repositories/drizzle/cms-backend-mysql.ts) run inside Drizzle transactions for multi-table writes (`articles` + `article_authors` + `article_revisions` + `article_status_history` + `scheduled_publications` + `activity_logs`; `epaper_editions` + `epaper_pages` + `epaper_publication_history`), with bounded pagination (`limit <= 50`) and allowlisted sort columns.
