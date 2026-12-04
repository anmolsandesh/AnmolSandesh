# Phase 8D — Step 6A: MariaDB Foreign Key Identifier Audit & Compatibility Report

- **Date:** 2026-12-04
- **Target Database:** `u812583413_anmol_stg` (Staging only — NOT executed)
- **Corrected Recovery SQL:** [`drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`](../../drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql) (`25,327` bytes)
- **Original Drizzle Migration (Untouched):** [`drizzle/0003_robust_black_bird.sql`](../../drizzle/0003_robust_black_bird.sql) (`11,495` bytes)

---

## 1. Investigation Findings (`#1059` Persistence & Root Cause)

1. **Current Recovery File Audit (`drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`):**
   - Already contains **zero** occurrences of `ai_generation_results_imported_article_id_imported_articles_id_fk` and **zero** identifiers over 64 characters (`138` unique backticked identifiers audited; maximum length `62` characters).
2. **Why `#1059` Appeared in Historical Docs / Stale Copies:**
   - [`docs/reports/PHASE-8D-MIGRATION-0003-RECOVERY-PLAN.md`](./PHASE-8D-MIGRATION-0003-RECOVERY-PLAN.md) (lines `294–325`) still contained the earlier pre-Step-6 inline SQL snippet using the 4 oversized Drizzle FK names (`65`, `71`, `79`, `65` chars). Anyone copying that historical inline SQL or importing an earlier downloaded `.sql` file hits `#1059` at FK #5.
   - A prominent `WARNING` banner has been added to the top of `PHASE-8D-MIGRATION-0003-RECOVERY-PLAN.md` redirecting to `drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`.
3. **Additional MariaDB/phpMyAdmin Hardening Applied:**
   - Replaced all `TABLE_SCHEMA=@db` guards in `drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql` with `TABLE_SCHEMA=DATABASE()` so every `PREPARE`/`EXECUTE`/`DEALLOCATE PREPARE` block is self-contained even if pasted standalone into the phpMyAdmin SQL box.

---

## 2. Renamed Foreign Key Constraints (`> 64` Chars Fixed)

All **4** constraints exceeding MariaDB's 64-character identifier limit in `drizzle/0003_robust_black_bird.sql` are renamed in [`drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`](../../drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql):

| FK # | Table & Referencing Column | Referenced Target & Rules | Original Name (Length) | Renamed Constraint (Length) | Delta |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 5 | `ai_generation_results.imported_article_id` | `imported_articles(id)` (`ON DELETE cascade ON UPDATE no action`) | `ai_generation_results_imported_article_id_imported_articles_id_fk` (**65**) | `fk_agr_imported_article` (**23**) | `-42` |
| 9 | `imported_article_duplicates.imported_article_id` | `imported_articles(id)` (`ON DELETE cascade ON UPDATE no action`) | `imported_article_duplicates_imported_article_id_imported_articles_id_fk` (**71**) | `fk_iad_imported_article` (**23**) | `-48` |
| 10 | `imported_article_duplicates.matched_imported_article_id` | `imported_articles(id)` (`ON DELETE set null ON UPDATE no action`) | `imported_article_duplicates_matched_imported_article_id_imported_articles_id_fk` (**79**) | `fk_iad_matched_imported` (**23**) | `-56` |
| 11 | `imported_article_duplicates.matched_cms_article_id` | `articles(id)` (`ON DELETE set null ON UPDATE no action`) | `imported_article_duplicates_matched_cms_article_id_articles_id_fk` (**65**) | `fk_iad_matched_cms` (**18**) | `-47` |

---

## 3. Complete 18 Foreign Key Constraint Audit

Every `FOREIGN KEY` constraint in `drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql` is explicitly named, unique, guarded via `information_schema.KEY_COLUMN_USAGE` on `(TABLE_SCHEMA, TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME)`, and verified `<= 64` characters (`100%` structural match with `drizzle/0003_robust_black_bird.sql`):

| FK # | Table (`COLUMN_NAME`) | References | Final Constraint Name | Length | Status |
| :--- | :--- | :--- | :--- | :---: | :--- |
| 1 | `ai_generation_jobs` (`imported_article_id`) | `imported_articles(id)` | `ai_generation_jobs_imported_article_id_imported_articles_id_fk` | **62** | Unchanged (`<= 64`) |
| 2 | `ai_generation_jobs` (`target_category_id`) | `categories(id)` | `ai_generation_jobs_target_category_id_categories_id_fk` | **54** | Unchanged (`<= 64`) |
| 3 | `ai_generation_jobs` (`requested_by`) | `users(id)` | `ai_generation_jobs_requested_by_users_id_fk` | **43** | Unchanged (`<= 64`) |
| 4 | `ai_generation_results` (`job_id`) | `ai_generation_jobs(id)` | `ai_generation_results_job_id_ai_generation_jobs_id_fk` | **53** | Unchanged (`<= 64`) |
| 5 | `ai_generation_results` (`imported_article_id`) | `imported_articles(id)` | **`fk_agr_imported_article`** | **23** | **Renamed (was 65)** |
| 6 | `ai_generation_results` (`cms_article_id`) | `articles(id)` | `ai_generation_results_cms_article_id_articles_id_fk` | **51** | Unchanged (`<= 64`) |
| 7 | `ai_generation_results` (`reviewed_by`) | `users(id)` | `ai_generation_results_reviewed_by_users_id_fk` | **45** | Unchanged (`<= 64`) |
| 8 | `ai_provider_configs` (`updated_by`) | `users(id)` | `ai_provider_configs_updated_by_users_id_fk` | **42** | Unchanged (`<= 64`) |
| 9 | `imported_article_duplicates` (`imported_article_id`) | `imported_articles(id)` | **`fk_iad_imported_article`** | **23** | **Renamed (was 71)** |
| 10 | `imported_article_duplicates` (`matched_imported_article_id`) | `imported_articles(id)` | **`fk_iad_matched_imported`** | **23** | **Renamed (was 79)** |
| 11 | `imported_article_duplicates` (`matched_cms_article_id`) | `articles(id)` | **`fk_iad_matched_cms`** | **18** | **Renamed (was 65)** |
| 12 | `imported_article_duplicates` (`reviewed_by`) | `users(id)` | `imported_article_duplicates_reviewed_by_users_id_fk` | **51** | Unchanged (`<= 64`) |
| 13 | `imported_articles` (`source_id`) | `rss_sources(id)` | `imported_articles_source_id_rss_sources_id_fk` | **45** | Unchanged (`<= 64`) |
| 14 | `imported_articles` (`fetch_run_id`) | `rss_fetch_runs(id)` | `imported_articles_fetch_run_id_rss_fetch_runs_id_fk` | **51** | Unchanged (`<= 64`) |
| 15 | `imported_articles` (`excluded_by`) | `users(id)` | `imported_articles_excluded_by_users_id_fk` | **41** | Unchanged (`<= 64`) |
| 16 | `rss_fetch_runs` (`source_id`) | `rss_sources(id)` | `rss_fetch_runs_source_id_rss_sources_id_fk` | **42** | Unchanged (`<= 64`) |
| 17 | `rss_fetch_runs` (`triggered_by`) | `users(id)` | `rss_fetch_runs_triggered_by_users_id_fk` | **39** | Unchanged (`<= 64`) |
| 18 | `rss_sources` (`created_by`) | `users(id)` | `rss_sources_created_by_users_id_fk` | **34** | Unchanged (`<= 64`) |

---

## 4. Non-FK Identifiers, Dynamic SQL & Structural Validation

| Audit Dimension | Result | Evidence |
| :--- | :---: | :--- |
| All backticked identifiers (`138` unique) | **PASS** | `0` over 64 chars (`maxConstraintLen: 62`) |
| All single-quoted identifier literals in guards | **PASS** | `over64SingleQuoted: []` (`0` over 64 chars) |
| Dynamic/implicit constraint names | **PASS** | All `7` PKs (`<= 30` chars), `3` `UNIQUE` keys (`<= 26` chars), `18` FKs (`<= 62` chars), and `11` secondary indexes (`<= 32` chars) are explicitly named; zero dynamic string concatenation builds names |
| Exact schema parity (`audit_step6a.mjs`) | **PASS** | `origTableCount: 7`, `recTableCount: 7`, `tableDiffCount: 0` (all columns, types, nullability, defaults, PKs, and UNIQUE keys match `0003_robust_black_bird.sql`), `fkDiffCount: 0`, `idxMatch: true` (`11/11`) |
| MariaDB syntax & safety (`check_recovery_sql.mjs`) | **PASS** | `25,327` bytes; `hasBreakpoint: false`; `hasDestructive: false`; `32` balanced `PREPARE`/`EXECUTE`/`DEALLOCATE PREPARE` blocks; balanced quotes & parentheses |
| Original migration & app code isolation | **PASS** | `drizzle/0003_robust_black_bird.sql`, `drizzle/meta/`, and `src/` untouched; zero live DB execution |

---

## 5. Next Required Manual Step (Staging `u812583413_anmol_stg` Only)

**Migration `0003` is NOT yet verified complete on staging.** To complete recovery:

1. In phpMyAdmin, select **`u812583413_anmol_stg`** (confirm it is NOT production).
2. Import [`drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql`](../../drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql) directly (do **not** paste historical snippets from earlier planning docs or re-upload an older file).
3. Follow verification Steps A–D in [`docs/reports/PHASE-8D-STEP-6-FK-RECOVERY-GUIDE.md`](./PHASE-8D-STEP-6-FK-RECOVERY-GUIDE.md) and confirm `7 / 18 / 11 / 3` plus matching columns and `__drizzle_migrations` reconciliation.
