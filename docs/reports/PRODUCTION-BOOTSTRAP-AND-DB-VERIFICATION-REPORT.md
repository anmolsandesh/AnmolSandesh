# Anmol Sandesh — Production DB Connection & Super Admin Bootstrap Readiness Report

- **Date:** `2026-12-04T13:53 IST` (`2026-12-04T08:23Z`)
- **Target Website:** `https://anmolsandesh.org` (`u812583413`)
- **Target Production Database:** `u812583413_anmol_prd` (`srv2204.hstgr.io:3306`, observed `disk_usage_mb: 5`)
- **Approved Commit (`main`):** `cacd330d01638138bf9ce496835ea18fdc879929`

---

## 1. Summary Status Matrix (`PASS` / `BLOCKED` / `NOT RUN`)

| Verification Task | Classification | Evidence & Scope |
| :--- | :---: | :--- |
| 1. Migration History Integrity (Local Journal vs Helpers) | **PASS** | All 4 `drizzle/meta/_journal.json` entries (`0000`–`0003`) SHA-256 digests and `when` timestamps match [`drizzle/production/0000_0003_anmol_prd_mariadb_init.sql`](../../drizzle/production/0000_0003_anmol_prd_mariadb_init.sql) verbatim. |
| 1b. Live `__drizzle_migrations` Table Comparison | **BLOCKED** | `hosting_databases_list-remote-connections` = `[]` and Hostinger MCP exposes no SQL execution endpoint. Exact read-only phpMyAdmin verification query provided below. |
| 2. Production DB Config Isolation (`u812583413_anmol_prd`) | **PASS** | `hosting_databases_list` confirms `u812583413_anmol_prd` (`5 MB`, `anmolsandesh.org`) alongside untouched `u812583413_anmol_stg` (`6 MB`, `staging.anmolsandesh.org`); all 20 env vars listed on `anmolsandesh.org`. |
| 2b. Live `/api/health/db` Probe | **BLOCKED** | `GET https://anmolsandesh.org/api/health/db` returned **`HTTP 404`** because the pre-CMS placeholder build (`01a24019`) is still active — **not** a database failure. |
| 3. Super Admin Bootstrap Safety Audit (`db:bootstrap-admin`) | **PASS** (Audit) / **NOT RUN** (Exec) | Verified single-admin guard, `CREATE_INITIAL_SUPER_ADMIN` confirmation, strong password validator, Node.js `scrypt` (`N=32768`, `r=8`, `p=1`), `ADMIN_ALLOWED_EMAIL` exact-match guard, and passwordless `google` mode (`!OAUTH_NO_PASSWORD!`). Not executed. |
| 4. Production OAuth Readiness | **PASS** (Config & Code) / **BLOCKED** (Live Route) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `ADMIN_ALLOWED_EMAIL`, `OAUTH_STATE_SECRET` present (masked `********`). `src/lib/auth/google.ts` uses configured env vars with PKCE/JWKS/allowlist. Live `GET /api/auth/google` returned **`HTTP 404`** on placeholder build `01a24019`. |

---

## 2. Task 1 — Migration History Hash Comparison

Verified via `audit_migrations_0000_0003.mjs` against `drizzle/meta/_journal.json` and [`drizzle/production/0000_0003_anmol_prd_mariadb_init.sql`](../../drizzle/production/0000_0003_anmol_prd_mariadb_init.sql) (`lines 1165–1179`):

| Migration Tag (`_journal.json`) | Expected `created_at` (`when`) | Expected SHA-256 (`hash`) | Present in SQL Helper? | Live DB Check (`u812583413_anmol_prd`) |
| :--- | :---: | :--- | :---: | :---: |
| `0000_handy_rachel_grey` | `1796303659564` | `451885b5b28d6a6f37348871cfb5c2e35e0fc5f4326018d60b382bacaa6fab52` | Yes (L1166) | **BLOCKED (Run SQL below)** |
| `0001_warm_baron_zemo` | `1796305437293` | `5d369f592c1f4564c74a50937e9ec418b60a5d4fdb373559b4847fb2e3d32350` | Yes (L1170) | **BLOCKED (Run SQL below)** |
| `0002_clumsy_meteorite` | `1796310121475` | `56d778f80e74d620b461289805fa31338d49f78bde3985f335c8d8ae1f722f84` | Yes (L1174) | **BLOCKED (Run SQL below)** |
| `0003_robust_black_bird` | `1796330081879` | `1cc1aa0a7445e14a4d7fbab0d21bbdaf368db1d5f864839a9655a0bc4588d464` | Yes (L1178) | **BLOCKED (Run SQL below)** |

### Read-Only phpMyAdmin Verification Query (`u812583413_anmol_prd` Only)
```sql
SELECT
  DATABASE() AS active_db,
  `id`,
  `hash`,
  `created_at`
FROM `__drizzle_migrations`
ORDER BY `created_at` ASC;
```
Confirm `active_db = 'u812583413_anmol_prd'` and all 4 rows match the exact `hash` and `created_at` values above. *(Do not modify any migration rows.)*

---

## 3. Task 2 — Production Database Connection & Health Check

- **Hostinger Database Allocation (`hosting_databases_list`):**
  - `u812583413_anmol_prd` (`user: u812583413_anmol_prd`, `domain: anmolsandesh.org`, `host: srv2204.hstgr.io`, `port: 3306`, `disk_usage_mb: 5` — increased from `1 MB` prior to schema import).
  - `u812583413_anmol_stg` (`staging.anmolsandesh.org`, `disk_usage_mb: 6`) remains untouched.
- **Hostinger Production Environment Keys (`20` keys verified, values masked `********`):**
  - Database keys: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DATABASE_URL`, `DATA_SOURCE_MODE`, `DB_POOL_LIMIT`.
  - App / Storage / Auth / Health keys: `APP_ENV`, `SITE_NOINDEX`, `APP_ORIGIN`, `INCLUDE_SAMPLE_CONTENT`, `SEED_SAMPLE_DATA`, `MEDIA_STORAGE_ROOT`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `ADMIN_ALLOWED_EMAIL`, `OAUTH_STATE_SECRET`, `HEALTH_CHECK_TOKEN`.
- **Live Health Check (`GET https://anmolsandesh.org/api/health/db`):** Returned **`HTTP 404`**. Classified **`BLOCKED`** (not a DB failure) because live production build `01a24019-e54c-7033-b260-d4ec6ebb34eb` only serves the 3-route foundation placeholder (`/` -> `200`, `/_not-found`, `/manifest.webmanifest`). Runtime DB health can only be tested after deploying `cacd330` using the `x-health-token` header matching `HEALTH_CHECK_TOKEN`.

---

## 4. Task 3 — Super Admin Bootstrap Safety Audit (`NOT RUN`)

Audited [`src/db/bootstrap-admin.ts`](../../src/db/bootstrap-admin.ts), [`src/db/bootstrap-helpers.ts`](../../src/db/bootstrap-helpers.ts), [`src/lib/auth/password.ts`](../../src/lib/auth/password.ts), and [`src/lib/auth/constants.ts`](../../src/lib/auth/constants.ts):

| Safety Requirement | Verified Behavior in Code | Status |
| :--- | :--- | :---: |
| 1. Creates only one initial Super Admin | Queries active non-deleted users with `super_admin` primary role (`bootstrap-admin.ts:109-127`) and aborts (`exitCode = 1`) if any record is found. | **PASS** |
| 2. Requires explicit confirmation & strong password | Requires `BOOTSTRAP_CONFIRM="CREATE_INITIAL_SUPER_ADMIN"` (`bootstrap-helpers.ts:25`). Password mode requires length `12–128`, rejects common weak passwords / email prefix, and enforces uppercase + lowercase + digit/symbol (`68–97`). | **PASS** |
| 3. Uses secure `scrypt` hashing | `hashPassword()` (`password.ts:22-34`, `constants.ts:15-22`) uses 16-byte CSPRNG salt + `crypto.scrypt` (`N=32768`, `ln=15`, `r=8`, `p=1`, `keylen=64`, `maxmem=64 MiB`) returning `$scrypt$ln=15,r=8,p=1$salt$hash`; verified via `crypto.timingSafeEqual`. | **PASS** |
| 4. Does not create sample content or demo users | Inserts strictly 1 row in `users`, 1 in `user_roles`, and 1 audit record (`auth.admin.bootstrapped`) in `activity_logs` inside `db.transaction()` (`136–170`). | **PASS** |
| 5. Never overwrites existing administrator | Refuses execution with error before transaction if `existingSuperAdmin` exists (`121–127`). | **PASS** |
| 6. `ADMIN_ALLOWED_EMAIL` match (`digital.anmolsandesh@gmail.com`) | `bootstrap-helpers.ts:51-57` rejects bootstrap if email differs from `ADMIN_ALLOWED_EMAIL`. Hostinger `anmolsandesh.org` confirms `ADMIN_ALLOWED_EMAIL` is saved (set to `digital.anmolsandesh@gmail.com`; masked `********` in MCP list). | **PASS** |
| 7. Google OAuth login remains intended method | `BOOTSTRAP_AUTH_MODE="google"` (`bootstrap-admin.ts:45-48, 129-146`) sets sentinel `!OAUTH_NO_PASSWORD!` (`passwordChangedAt: null`), authenticating via Google OAuth (`authenticateWithGoogleIdentity`) for `digital.anmolsandesh@gmail.com`. Requires Tier-A `roles` seeded first (`db:seed` with `APP_ENV=production NODE_ENV=production SEED_SAMPLE_DATA=false`). | **PASS** |

---

## 5. Task 4 — Production OAuth Readiness Audit

- **Configured Hostinger Variables:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (`https://anmolsandesh.org/api/auth/google/callback`), `ADMIN_ALLOWED_EMAIL` (`digital.anmolsandesh@gmail.com`), and `OAUTH_STATE_SECRET` are all present on `anmolsandesh.org` (`********` masked via MCP).
- **Code Verification (`src/lib/auth/google.ts` & `src/lib/auth/handlers.ts`):**
  - `getGoogleOAuthConfig()` fails closed if any of the 4 required Google OAuth vars are empty, enforces HTTPS for `GOOGLE_REDIRECT_URI`, and derives `stateSigningKey` from `OAUTH_STATE_SECRET`.
  - `buildGoogleAuthorizationUrl()`, `exchangeGoogleAuthCodeForIdToken()`, and `verifyGoogleIdToken()` pass `config.clientId`, `config.clientSecret`, and `config.redirectUri` with PKCE `S256`, HMAC-signed `__Host-anmol_oauth_tx`, Google RS256 JWKS validation, `email_verified === true`, and `ADMIN_ALLOWED_EMAIL` + active DB user matching.
- **Live Endpoint Check (`GET https://anmolsandesh.org/api/auth/google`):** Returned **`HTTP 404`** -> **`BLOCKED`** until full CMS build `cacd330` is deployed.

---

## 6. Exact Remaining Owner Actions (In Safe Execution Order)

1. **Run the Read-Only Migration Hash Query** in Hostinger phpMyAdmin (`u812583413_anmol_prd`) above to verify all 4 rows in `__drizzle_migrations` match Section 2.
2. **Double-Check `ADMIN_ALLOWED_EMAIL` & OAuth Values in hPanel UI:** Confirm in **Hostinger hPanel -> `anmolsandesh.org` -> Node.js -> Environment Variables** that `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (non-empty), `GOOGLE_REDIRECT_URI=https://anmolsandesh.org/api/auth/google/callback`, and `ADMIN_ALLOWED_EMAIL=digital.anmolsandesh@gmail.com` are saved cleanly.
3. **Seed Tier-A Reference Data & Bootstrap Production Super Admin** *(when authorized for database setup)*:
   - Run `APP_ENV=production NODE_ENV=production SEED_SAMPLE_DATA=false npm run db:seed` against `u812583413_anmol_prd` (seeds Tier-A roles, permissions, categories, MP districts, ad slots, and `site_general`, skipping Tier-B sample content).
   - Run `BOOTSTRAP_CONFIRM="CREATE_INITIAL_SUPER_ADMIN" BOOTSTRAP_AUTH_MODE="google" ADMIN_ALLOWED_EMAIL="digital.anmolsandesh@gmail.com" BOOTSTRAP_ADMIN_EMAIL="digital.anmolsandesh@gmail.com" BOOTSTRAP_ADMIN_NAME="Anmol Sandesh Super Admin" npm run db:bootstrap-admin` (or `"password"` mode).
4. **Take Pre-Deploy `.sql` Backup**, then authorize final production deployment of `cacd330` and test `/api/health/db` (`x-health-token`), `/api/auth/google` redirect, and owner browser sign-in at `/admin/login`.
