-- =============================================================================
-- Anmol Sandesh Production — Role Hierarchy & Reporter Editorial Workflow Upgrade
-- Target Database : u812583413_anmol_prd (MariaDB / MySQL via phpMyAdmin)
-- Corresponding Drizzle Migration: drizzle/0004_cute_mole_man.sql
-- Safety Rules    : 1. Export a fresh .sql backup BEFORE running.
--                   2. 100% Additive & Idempotent (uses information_schema guards).
--                   3. Zero DROP / TRUNCATE / DELETE statements.
--                   4. Existing Super Admin (digital.anmolsandesh@gmail.com) preserved.
--                   5. All constraint/index names <= 64 characters (MariaDB #1059 safe).
-- =============================================================================

START TRANSACTION;

-- 1. Seed `end_user` role with deterministic UUID matching src/db/seed.ts
INSERT INTO `roles` (`id`, `slug`, `label_hi`, `label_en`, `description`, `hierarchy_rank`, `is_system`)
VALUES (
  'eaa63806-c0cb-421f-95b8-e0e839e854b7',
  'end_user',
  'सामान्य उपयोगकर्ता (End User)',
  'End User',
  'सामान्य Google पंजीकृत पाठक खाता (प्रोफ़ाइल मात्र; कोई CMS या संपादकीय अनुमति नहीं)।',
  10,
  1
)
ON DUPLICATE KEY UPDATE
  `label_hi` = VALUES(`label_hi`),
  `label_en` = VALUES(`label_en`),
  `description` = VALUES(`description`),
  `hierarchy_rank` = VALUES(`hierarchy_rank`);

-- 2. Refresh Master Admin / Admin descriptive metadata safely
UPDATE `roles` SET `label_en` = 'Master Admin', `label_hi` = 'मास्टर एडमिन (Super Admin)' WHERE `slug` = 'super_admin';
UPDATE `roles` SET `label_en` = 'Admin', `label_hi` = 'प्रशासक (Admin)' WHERE `slug` = 'administrator';

COMMIT;

-- 3. Additive columns (guarded via information_schema.COLUMNS for MariaDB & MySQL)
SELECT COUNT(*) INTO @exists FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'assigned_admin_id';
SET @sql = IF(@exists = 0, 'ALTER TABLE `users` ADD COLUMN `assigned_admin_id` char(36) NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar_url';
SET @sql = IF(@exists = 0, 'ALTER TABLE `users` ADD COLUMN `avatar_url` varchar(500) NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'articles' AND COLUMN_NAME = 'supporting_notes';
SET @sql = IF(@exists = 0, 'ALTER TABLE `articles` ADD COLUMN `supporting_notes` text NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'articles' AND COLUMN_NAME = 'assigned_reviewer_id';
SET @sql = IF(@exists = 0, 'ALTER TABLE `articles` ADD COLUMN `assigned_reviewer_id` char(36) NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Additive secondary indexes (guarded via information_schema.STATISTICS)
SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_users_assigned_admin';
SET @sql = IF(@exists = 0, 'CREATE INDEX `idx_users_assigned_admin` ON `users` (`assigned_admin_id`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'articles' AND INDEX_NAME = 'idx_articles_reviewer';
SET @sql = IF(@exists = 0, 'CREATE INDEX `idx_articles_reviewer` ON `articles` (`assigned_reviewer_id`, `workflow_status`)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Additive Foreign Keys (guarded via information_schema.KEY_COLUMN_USAGE)
SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'assigned_admin_id' AND REFERENCED_TABLE_NAME = 'users';
SET @sql = IF(@exists = 0, 'ALTER TABLE `users` ADD CONSTRAINT `users_assigned_admin_id_users_id_fk` FOREIGN KEY (`assigned_admin_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE NO ACTION', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT COUNT(*) INTO @exists FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'articles' AND COLUMN_NAME = 'assigned_reviewer_id' AND REFERENCED_TABLE_NAME = 'users';
SET @sql = IF(@exists = 0, 'ALTER TABLE `articles` ADD CONSTRAINT `articles_assigned_reviewer_id_users_id_fk` FOREIGN KEY (`assigned_reviewer_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE NO ACTION', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 6. Record Drizzle migration 0004_cute_mole_man idempotently
INSERT INTO `__drizzle_migrations` (`hash`, `created_at`)
SELECT '1c12cd05084f6c9791f8d7708fa0278a483b92f06dc2f90b71a7e202cd346010', 1796379070224 FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM `__drizzle_migrations`
  WHERE `hash` = '1c12cd05084f6c9791f8d7708fa0278a483b92f06dc2f90b71a7e202cd346010'
     OR `created_at` = 1796379070224
);

-- 7. Post-Import Verification Summary (Expected: 40 / 82 / 39 / 5 / 1 / 2 / 2)
SELECT
  DATABASE() AS active_db,
  (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> '__drizzle_migrations') AS app_table_count,
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk_count,
  (SELECT COUNT(DISTINCT CONCAT(TABLE_NAME, '.', INDEX_NAME)) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 1 AND INDEX_NAME LIKE 'idx_%') AS secondary_idx_count,
  (SELECT COUNT(*) FROM `__drizzle_migrations`) AS drizzle_migration_rows,
  (SELECT COUNT(*) FROM `roles` WHERE `slug` = 'end_user') AS end_user_role_present,
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME IN ('assigned_admin_id', 'avatar_url')) AS users_new_cols,
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'articles' AND COLUMN_NAME IN ('supporting_notes', 'assigned_reviewer_id')) AS articles_new_cols;
