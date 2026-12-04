# Anmol Sandesh — Production OAuth Verification & Database Initialization Readiness Report

- **Date:** `2026-12-04T13:42 IST` (`2026-12-04T08:12Z`)
- **Target Production Website:** `https://anmolsandesh.org` (`u812583413`)
- **Target Production Database:** `u812583413_anmol_prd` (`srv2204.hstgr.io:3306`)

---

## 1. Status Classification Matrix (`PASS` / `BLOCKED` / `NOT RUN`)

| Check Item | Classification | Evidence & Findings |
| :--- | :---: | :--- |
| 1. Production OAuth Configuration | **PASS (Keys Present / Masked)** | `hosting_nodejs_list-environment-variables` (`anmolsandesh.org`) lists all `20` variables including `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `ADMIN_ALLOWED_EMAIL`, and `OAUTH_STATE_SECRET` (masked `********`). No staging OAuth variables modified. |
| 2. Production OAuth Start Endpoint (`GET /api/auth/google`) | **BLOCKED (Pre-CMS Build Active)** | Returned **`HTTP 404`** (`HasLocation=False`) because `anmolsandesh.org` currently runs `01a24019-e54c-7033-b260-d4ec6ebb34eb` (`2026-12-04T08:09:28Z`), rebuilt by Hostinger from `anmolsandesh-main_20261203_145708.zip` (3-route foundation placeholder `/`, `/_not-found`, `/manifest.webmanifest` only). Cannot verify live Google redirect until the full CMS build (`cacd330`) is deployed. |
| 3. Production DB Connectivity & Active Database Identity | **PASS (Hostinger Config)** / **BLOCKED (Live Runtime Probe)** | `hosting_databases_list` confirms `u812583413_anmol_prd` (`user: u812583413_anmol_prd`, `srv2204.hstgr.io:3306`, `disk_usage_mb: 1`) is assigned solely to `anmolsandesh.org`, with `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, and `DATABASE_URL` registered on `anmolsandesh.org`. However, `GET https://anmolsandesh.org/api/health/db` returned **`HTTP 404`** (route absent in `01a24019`) and `hosting_databases_list-remote-connections` is **`[]`**. |
| 4. Production DB Empty-Table Verification (`existing_tables = 0`) | **BLOCKED (Owner phpMyAdmin Check Required)** | `disk_usage_mb: 1` suggests a fresh DB, but Hostinger MCP has no SQL runner and remote MySQL is `[]`. **STOP condition enforced:** owner must run the Pre-Import Check SQL in phpMyAdmin on `u812583413_anmol_prd` and confirm `active_db = 'u812583413_anmol_prd'` and `existing_tables = 0` immediately before importing. |
| 5. SQL Helper Integrity & Import Instructions | **PASS (Static)** / **NOT RUN (Live Import)** | [`drizzle/production/0000_0003_anmol_prd_mariadb_init.sql`](../../drizzle/production/0000_0003_anmol_prd_mariadb_init.sql) (`83,861` bytes, `1,192` lines) verified: `40` app tables (`+ 1` `__drizzle_migrations` = `41`), `80` FKs (`maxLen = 62`, `0` over `64`), `37` secondary indexes, `22` `uq_*` unique constraints, `4` migration rows, `0` breakpoints, `0` destructive DDL. Not executed. |

---

## 2. Exact Hostinger phpMyAdmin Import Instructions (`u812583413_anmol_prd` Only)

> [!CAUTION]
> **Target Verification Mandatory:** Confirm phpMyAdmin's top breadcrumb shows **`Database: u812583413_anmol_prd`** — **NEVER** `u812583413_anmol_stg`. Do **not** execute `db:seed`, `db:bootstrap-admin`, or deploy the CMS during this step.

### Step 1 — Pre-Import Safety Check (Required Gate)
1. Log in to **Hostinger hPanel -> Databases -> Management**.
2. Click **Enter phpMyAdmin** next to **`u812583413_anmol_prd`** (assigned to `anmolsandesh.org`).
3. Open the **SQL** tab and execute:
```sql
SELECT DATABASE() AS active_db, COUNT(*) AS existing_tables
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE();
```
4. **Gate Condition:** Proceed **ONLY** if the query returns:
   - `active_db` = `u812583413_anmol_prd`
   - `existing_tables` = `0`
   - *(If `existing_tables > 0`, **STOP** and export a full `.sql` backup before taking any further action.)*

### Step 2 — Import Production Schema (`0000`–`0003`)
1. Stay inside **`u812583413_anmol_prd`** and click the **Import** tab.
2. Under **File to import**, select:
   `D:\AnmolSandesh-main\drizzle\production\0000_0003_anmol_prd_mariadb_init.sql`
3. Format: **SQL** (keep defaults).
4. Click **Import** (or **Go**).

### Step 3 — Post-Import Verification Queries
Run the following read-only queries in the **SQL** tab of `u812583413_anmol_prd`:
```sql
SELECT
  DATABASE() AS active_db,
  (SELECT COUNT(*) FROM information_schema.TABLES
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME <> '__drizzle_migrations') AS app_table_count,
  (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
   WHERE TABLE_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'FOREIGN KEY') AS fk_count,
  (SELECT COUNT(DISTINCT CONCAT(TABLE_NAME, '.', INDEX_NAME)) FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 1 AND INDEX_NAME LIKE 'idx_%') AS secondary_idx_count,
  (SELECT COUNT(DISTINCT INDEX_NAME) FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 0 AND INDEX_NAME LIKE 'uq_%') AS unique_constraint_count,
  (SELECT COUNT(*) FROM `__drizzle_migrations`) AS drizzle_migration_rows;

SELECT `id`, `hash`, `created_at`
FROM `__drizzle_migrations`
ORDER BY `created_at` ASC;
```

**Required Expected Results:**
- `active_db`: `u812583413_anmol_prd`
- `app_table_count`: **`40`**
- `fk_count`: **`80`**
- `secondary_idx_count`: **`37`**
- `unique_constraint_count`: **`22`**
- `drizzle_migration_rows`: **`4`** (`0000`–`0003` hashes matching `_journal.json`)

### Step 4 — Post-Import Baseline Backup
1. After confirming `40 / 80 / 37 / 22 / 4`, open **Export -> Quick -> SQL -> Go** on `u812583413_anmol_prd` and save the clean schema `.sql` baseline backup before any future Tier-A seeding or Super Admin bootstrap.

---

## 3. Protection & Isolation Confirmation
- Zero production SQL queries executed; zero seeding; zero admin bootstrap; zero CMS deployment (`01a24019` placeholder unchanged); zero DNS changes; zero Hostinger env vars overwritten; AI/Cron disabled; staging (`u812583413_anmol_stg`, `staging.anmolsandesh.org`) completely untouched; zero secrets exposed.
