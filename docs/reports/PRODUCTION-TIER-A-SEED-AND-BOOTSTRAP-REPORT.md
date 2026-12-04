# Anmol Sandesh — Production Tier-A Seed & Super Admin Bootstrap Report

- **Date:** `2026-12-04T13:59 IST` (`2026-12-04T08:29Z`)
- **Target Database:** `u812583413_anmol_prd` (`srv2204.hstgr.io:3306`, assigned to `anmolsandesh.org`)
- **Overall Execution Status:** **`STOPPED AT STEP 1 PREFLIGHT (BLOCKED BY MISSING DB CONNECTION ACCESS)`**

> [!CAUTION]
> Per **Step 1 Rule 6** (*"Stop if any check fails or the database identity is uncertain"*) and the strict safety rules, execution stopped cleanly **before** running `npm run db:seed` or `npm run db:bootstrap-admin`. From this workspace (`D:\AnmolSandesh-main`), there is **no direct SQL or MySQL connection** to `u812583413_anmol_prd`: `.env` and `.env.local` do not exist, Hostinger `DATABASE_URL` and `DB_PASSWORD` are masked (`********`), `hosting_databases_list-remote-connections` is `[]`, and Hostinger MCP provides no SSH/terminal/SQL execution tool.

---

## 1. Execution Matrix (`PASS` / `BLOCKED` / `NOT RUN`)

| Step | Classification | Evidence & Scope |
| :--- | :---: | :--- |
| **Step 1 — Final Preflight** | **PARTIAL PASS / BLOCKED** | Hostinger config (`u812583413_anmol_prd`, `5 MB`; `20` masked env vars including `ADMIN_ALLOWED_EMAIL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SEED_SAMPLE_DATA`, `APP_ENV`) verified via MCP. **Blocked** on live SQL connection check (`SELECT DATABASE()` and active `super_admin` count = `0`) because `.env` = `False`, `.env.local` = `False`, remote MySQL = `[]`, and no Hostinger SSH/SQL MCP tool exists. |
| **Step 2 — Tier-A Reference Seed** | **NOT RUN** | Requires live MySQL connection to `u812583413_anmol_prd`. Code inspection of `src/db/seed.ts` confirms Tier-A determinism and automatic Tier-B skip when `APP_ENV=production NODE_ENV=production SEED_SAMPLE_DATA=false`. |
| **Step 3 — Initial Super Admin Bootstrap** | **NOT RUN** | Strictly dependent on Step 2 succeeding and live DB connection to `u812583413_anmol_prd`. |
| **Step 4 — Post-Execution DB Verification** | **NOT RUN** | Dependent on Steps 2 and 3; exact verification SQL and expected codebase counts are provided below. |

---

## 2. Step 1 Preflight Details & Observed Evidence

1. **Database Allocation (`hosting_databases_list`):**
   - `u812583413_anmol_prd` (`user: u812583413_anmol_prd`, `domain: anmolsandesh.org`, `host: srv2204.hstgr.io`, `port: 3306`, `disk_usage_mb: 5`).
   - `u812583413_anmol_stg` (`staging.anmolsandesh.org`, `disk_usage_mb: 6`) remains untouched.
2. **Hostinger Environment Variable Keys (`hosting_nodejs_list-environment-variables` on `anmolsandesh.org`):**
   - Verified `20` masked (`********`) keys present: `GOOGLE_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, `APP_ENV`, `SITE_NOINDEX`, `APP_ORIGIN`, `DATA_SOURCE_MODE`, `DB_POOL_LIMIT`, `INCLUDE_SAMPLE_CONTENT`, `SEED_SAMPLE_DATA`, `MEDIA_STORAGE_ROOT`, `GOOGLE_REDIRECT_URI`, `ADMIN_ALLOWED_EMAIL`, `OAUTH_STATE_SECRET`, `HEALTH_CHECK_TOKEN`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DATABASE_URL`.
   - *Limitation:* Hostinger MCP masks all values as `********`; exact plaintext values of `ADMIN_ALLOWED_EMAIL`, `SEED_SAMPLE_DATA`, and `DATABASE_URL` cannot be echoed back through MCP.
3. **Why Local Execution Was Blocked (`src/db/cli-env.ts` & Network Boundary):**
   - `Test-Path D:\AnmolSandesh-main\.env` -> `False`; `Test-Path D:\AnmolSandesh-main\.env.local` -> `False`.
   - `hosting_databases_list-remote-connections` (`anmolsandesh.org`) -> `[]`.
   - `src/db/seed.ts` and `src/db/bootstrap-admin.ts` both require a live `DATABASE_URL` (`mysql://...`) and exit with code `1` when unconfigured. No staging credentials were substituted, and remote MySQL / DB passwords were **not** altered.

---

## 3. Exact Expected Tier-A Seed Counts (`src/db/seed.ts`)

Audited directly from `src/lib/admin/permissions.ts`, `src/data/categories.ts`, and `src/db/seed.ts`:

| Table | Expected Tier-A Count | Notes |
| :--- | :---: | :--- |
| `roles` | **7** | `super_admin`, `administrator`, `editor`, `sub_editor`, `reporter`, `content_writer`, `epaper_manager` |
| `permissions` | **25** | Distinct permission codes across CMS & AI Newsroom |
| `role_permissions` | **101** | Explicit role-to-permission mappings |
| `categories` | **14** | Primary navigation & editorial categories (`is_sample = 0`) |
| `subcategories` | **34** | `27` topic/initial-district subcategories + `7` MP district subcategories |
| `advertisement_slots` | **4** | `header-leaderboard`, `sidebar-rect`, `in-article-banner`, `epaper-footer` |
| `site_settings` | **1** | `setting_key = 'site_general'` |
| `articles`, `breaking_news`, `media_assets`, `epaper_editions` | **0** | Zero demo/sample records (`SEED_SAMPLE_DATA=false` & `isProductionEnv` skips Tier-B) |

---

## 4. Exact Pre-Check & Post-Execution Verification SQL (phpMyAdmin on `u812583413_anmol_prd`)

### A. Step 1 Pre-Seed Check (Run First in phpMyAdmin)
```sql
SELECT DATABASE() AS active_db;

SELECT
  (SELECT COUNT(*) FROM `users` u
   JOIN `roles` r ON r.id = u.primary_role_id
   WHERE r.slug = 'super_admin' AND u.is_active = 1 AND u.deleted_at IS NULL) AS active_super_admins,
  (SELECT COUNT(*) FROM `users`) AS total_users,
  (SELECT COUNT(*) FROM `roles`) AS total_roles;
```
Required before seeding/bootstrap: `active_db = 'u812583413_anmol_prd'`, `active_super_admins = 0`, `total_users = 0`.

### B. Step 4 Post-Execution Verification Queries (Run After Steps 2 & 3 Complete)
```sql
-- 1. Verify active Super Admin & Google-only auth mode
SELECT
  u.id,
  u.name,
  u.email,
  r.slug AS role_slug,
  u.password_hash = '!OAUTH_NO_PASSWORD!' AS is_google_only_auth,
  u.is_active,
  u.deleted_at,
  u.password_changed_at
FROM `users` u
JOIN `roles` r ON r.id = u.primary_role_id;
-- Expected: exactly 1 row: email='digital.anmolsandesh@gmail.com', role_slug='super_admin', is_google_only_auth=1, is_active=1

-- 2. Verify Tier-A counts & zero sample content
SELECT
  (SELECT COUNT(*) FROM `roles`) AS roles_cnt,
  (SELECT COUNT(*) FROM `permissions`) AS permissions_cnt,
  (SELECT COUNT(*) FROM `role_permissions`) AS role_permissions_cnt,
  (SELECT COUNT(*) FROM `categories`) AS categories_cnt,
  (SELECT COUNT(*) FROM `subcategories`) AS subcategories_cnt,
  (SELECT COUNT(*) FROM `advertisement_slots`) AS ad_slots_cnt,
  (SELECT COUNT(*) FROM `site_settings`) AS site_settings_cnt,
  (SELECT COUNT(*) FROM `users`) AS users_cnt,
  (SELECT COUNT(*) FROM `articles`) AS articles_cnt,
  (SELECT COUNT(*) FROM `breaking_news`) AS breaking_cnt,
  (SELECT COUNT(*) FROM `media_assets`) AS media_cnt,
  (SELECT COUNT(*) FROM `epaper_editions`) AS epaper_cnt;
-- Expected: 7, 25, 101, 14, 34, 4, 1, 1, 0, 0, 0, 0

-- 3. Verify bootstrap audit log entry
SELECT `action`, `entity_type`, `entity_label`, `actor_role_slug`, `status`, `details`, `created_at`
FROM `activity_logs`
WHERE `action` = 'auth.admin.bootstrapped'
ORDER BY `created_at` DESC;
```

---

## 5. Remaining Owner Actions to Execute Steps 2 & 3 Safely

Choose **one** sanctioned path to run Steps 2 and 3 against `u812583413_anmol_prd`:

1. **Option A — Run Directly via Hostinger SSH / Terminal (Recommended, keeps Remote MySQL closed):**
   - Open Hostinger **hPanel -> Advanced -> SSH Access / Terminal** (or run inside the deployed app environment where Hostinger's `DATABASE_URL` points to `u812583413_anmol_prd` on `localhost:3306`), run the exact commands below with production `DATABASE_URL`:
     ```bash
     APP_ENV=production NODE_ENV=production SEED_SAMPLE_DATA=false npm run db:seed
     BOOTSTRAP_CONFIRM="CREATE_INITIAL_SUPER_ADMIN" BOOTSTRAP_AUTH_MODE="google" ADMIN_ALLOWED_EMAIL="digital.anmolsandesh@gmail.com" BOOTSTRAP_ADMIN_EMAIL="digital.anmolsandesh@gmail.com" BOOTSTRAP_ADMIN_NAME="Anmol Sandesh Super Admin" npm run db:bootstrap-admin
     ```
2. **Option B — Temporary Authorized Remote MySQL Window:**
   - Temporarily allowlist your IP in Hostinger **Remote MySQL** for `u812583413_anmol_prd` (and set a temporary local `.env.local` `DATABASE_URL` pointing **only** to `u812583413_anmol_prd`), run Steps 1–4, then remove the Remote MySQL IP rule and delete `.env.local` immediately.
3. **Option C — Zero-SSH Deterministic phpMyAdmin SQL Alternative:**
   - If neither SSH nor Remote MySQL is desired before deploying the CMS, request generating a verified phpMyAdmin SQL script mirroring `db:seed` (Tier-A only) + Google-only Super Admin bootstrap (`!OAUTH_NO_PASSWORD!` + `auth.admin.bootstrapped` audit row) using the exact same `stableUuid()` IDs as `src/db/seed.ts`.
