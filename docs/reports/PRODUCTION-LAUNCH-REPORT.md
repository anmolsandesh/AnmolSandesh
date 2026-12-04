# Anmol Sandesh — Production Launch Report (`https://anmolsandesh.org`)

- **Report Date / Window:** `2026-12-04T13:01 IST` – `2026-12-04T13:10 IST` (`2026-12-04T07:31Z` – `07:40Z`)
- **Final Verdict:** **`BLOCKED — DEPLOYMENT STOPPED AT SAFETY GATE (DO NOT FORCE LAUNCH)`**
- **Target Production Domain:** `https://anmolsandesh.org` (`www.anmolsandesh.org` also active)
- **Approved Git Commit (`main`):** `cacd330d01638138bf9ce496835ea18fdc879929` (`cacd330`)
- **Current Live Hostinger Production Deployment ID:** `01a23b3a-bf7e-72ac-b6c3-cf893d353922` (Old pre-CMS foundation build from `2026-12-03T09:27:15Z`, left safely untouched)

> [!CAUTION]
> **Why Deployment Was Stopped:** Critical production prerequisites on Hostinger (`anmolsandesh.org`) are currently unmet: **zero production database exists**, **no production DB backup exists**, and **zero production environment variables (`[]`) are configured**. Because the approved CMS codebase (`cacd330`) enforces fail-closed MySQL + OAuth checks in `NODE_ENV=production`, deploying `cacd330` now would replace the current placeholder site with broken `500`/`503` responses across public and admin routes.

---

## 1. GitHub `main` & Local Working Tree Verification

| Check | Observed Value | Status |
| :--- | :--- | :---: |
| Remote Repository | `https://github.com/anmolsandesh/AnmolSandesh.git` (`origin`) | **PASS** |
| Local `HEAD` & `origin/main` | `cacd330d01638138bf9ce496835ea18fdc879929` (`feat: complete Anmol Sandesh digital newsroom and branding`) | **PASS** |
| Branch Sync (`origin/main..HEAD` / `HEAD..origin/main`) | `0` commits ahead / `0` commits behind (latest approved code already pushed) | **PASS** |
| Tracked Local Modifications | `0` modified/staged tracked files | **PASS** |
| Untracked Local Paths | `docs/reports/`, `drizzle/recovery/` (report & staging SQL helpers only) | **INFO** |

No duplicate commits were created and no tracked files were modified.

---

## 2. Hostinger Production Infrastructure & Deployment Audit

| Dimension | Observed Hostinger State (`anmolsandesh.org`) | Status |
| :--- | :--- | :---: |
| Hosting Account / Plan | `username: u812583413`, Order `1008682419` (`hostinger_business_v3`, active) | **PASS** |
| Website Record | `vhost_type: main`, `website_type: nodejs`, `is_enabled: true`, `root_directory: /home/u812583413/domains/anmolsandesh.org/public_html` | **PASS** |
| Active Build / Deployment ID | `01a23b3a-bf7e-72ac-b6c3-cf893d353922` (`state: completed`, `2026-12-03T09:27:15Z`, `archive: anmolsandesh-main_20261203_145708.zip`, `message: "Enable workerThreads for Hostinger Turbopack build"`) | **OUTDATED (Pre-CMS)** |
| Built Routes in Live Deployment | `/`, `/_not-found`, `/manifest.webmanifest` only (`3` static routes) | **OUTDATED** |
| Node.js Runtime & Entry | Node.js `22` (`/opt/alt/alt-nodejs22/root/bin/node`), `app_type: next`, `output_directory: .next`, `package_manager: npm`, `.htaccess` Passenger startup `server.js` | **PASS** |
| Git Auto-Deployment (`anmolsandesh.org`) | `gitAutoDeployment: null`; linked Git repositories: `[]` | **INFO** |
| Environment Variables | `[]` (**0 variables configured on `anmolsandesh.org`**) | **BLOCKED** |
| SSL & HTTPS Enforcement | `ssl.status: active` (`hssl`, `is_lifetime: true`, `is_https_redirect_enabled: true`, `expires_at: 2027-02-26T07:51:54Z`) | **PASS** |
| Domain & Registration Status | `status: active`, `is_locked: true`, `is_privacy_protected: true`, owner email verified, NS `ns1.dns-parking.com` / `ns2.dns-parking.com` | **PASS** |
| DNS Configuration (Untouched) | `@` `ALIAS` `anmolsandesh.org.cdn.hstgr.net.`, `www` `CNAME` `www.anmolsandesh.org.cdn.hstgr.net.`, `ftp` `A` `145.79.213.102`, `staging` `ALIAS` `staging.anmolsandesh.org.cdn.hstgr.net.` | **PASS** |
| CDN / Cache / Redirects | CDN enabled (`true`), Cache disabled (`false`), Website redirects `[]` | **PASS** |
| Access Lock / Maintenance Wall | None — no password block or redirect exists; `/` serves the old foundation placeholder page | **INFO** |
| Dependency Vulnerabilities | `hosting_nodejs_list-vulnerabilities` returned `[]` | **PASS** |

---

## 3. Database & Backup Status

| Check | Observed Value | Status |
| :--- | :--- | :---: |
| Account Databases (`hosting_databases_list` for `u812583413`) | `total: 1` — **only** `u812583413_anmol_stg` (assigned to `staging.anmolsandesh.org`, `6 MB`, `srv2204.hstgr.io:3306`) | **BLOCKED** |
| Dedicated Production Database | **None** (`0` databases assigned to `anmolsandesh.org`) | **BLOCKED** |
| Production DB Backup Status | **Not available** — no production database exists to back up yet | **BLOCKED** |
| Staging Database Isolation | `u812583413_anmol_stg` was **not** connected to production and staging migrations were **not** run on production | **PASS** |
| Schema Readiness Note (`drizzle/0000`–`0003`) | Local check (`check_all_drizzle.mjs`) confirms `0000`, `0001`, and `0002` have `0` identifiers over 64 chars (MariaDB-safe); `0003` has `4` FKs over 64 chars (`65`, `71`, `79`, `65`) and is queried **only** by Phase 8 newsroom modules | **INFO** |

---

## 4. Environment Separation & Production-Only Configuration Matrix

Staging (`staging.anmolsandesh.org`) and Production (`anmolsandesh.org`) remain strictly isolated. No staging credentials, OAuth secrets, Gemini API keys, or cron secrets were copied to production.

| Variable | Staging (`staging.anmolsandesh.org`) | Required Production (`anmolsandesh.org`) | Current Prod State |
| :--- | :--- | :--- | :---: |
| `APP_ENV` | `"staging"` | `"production"` | Missing (`[]`) |
| `SITE_NOINDEX` | `"true"` | `"false"` | Missing (`[]`) |
| `APP_ORIGIN` | `https://staging.anmolsandesh.org` | `https://anmolsandesh.org` | Missing (`[]`) |
| `DATA_SOURCE_MODE` | `"mysql"` | `"mysql"` (required; `production` fails closed without MySQL) | Missing (`[]`) |
| `DATABASE_URL` | `u812583413_anmol_stg` | Dedicated new production MySQL URL (`mysql://<prod_user>:<prod_pass>@srv2204.hstgr.io:3306/<prod_db>`) | **No Prod DB** |
| `DB_POOL_LIMIT` | `"10"` | `"10"` | Missing (`[]`) |
| `INCLUDE_SAMPLE_CONTENT` | `"true"` | `"false"` | Missing (`[]`) |
| `SEED_SAMPLE_DATA` | `"true"` | `"false"` (plus `seed.ts` skips Tier-B automatically when `APP_ENV=production`) | Missing (`[]`) |
| `MEDIA_STORAGE_ROOT` | `/home/u812583413/domains/staging.anmolsandesh.org/media-storage` | `/home/u812583413/domains/anmolsandesh.org/media-storage` | Missing (`[]`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `OAUTH_STATE_SECRET` | Staging OAuth client | Dedicated Production Google Cloud OAuth credentials | Missing (`[]`) |
| `GOOGLE_REDIRECT_URI` | `https://staging.anmolsandesh.org/api/auth/google/callback` | `https://anmolsandesh.org/api/auth/google/callback` | Missing (`[]`) |
| `ADMIN_ALLOWED_EMAIL` | Configured staging admin | Owner-authorized production admin email | Missing (`[]`) |
| `HEALTH_CHECK_TOKEN` | Staging token | Unique production token (`x-health-token` header on `/api/health/db`) | Missing (`[]`) |
| `AI_PROVIDER`, `AI_MODEL`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `CUSTOM_AI_API_KEY` | Staging AI testing | **OMIT / KEEP DISABLED** in production per launch policy (#9) | Disabled (omitted) |
| `NEWSROOM_CRON_SECRET` & Hostinger Cron Jobs | Staging cron testing | **OMIT / KEEP DISABLED** (`hosting_cron-jobs_list` = `[]`) | Disabled (`[]`) |

---

## 5. Verification Results (Local Codebase & Live HTTP Baseline)

### A. Local Verification on Approved Commit `cacd330` (`PASS`)
Executed cleanly after all audits with **0 failures** and **0 skipped tests**:
- `npm run lint` -> **PASS** (`0` errors)
- `npx tsc --noEmit` -> **PASS** (`0` errors)
- `npm run test:auth` -> **PASS** (`16/16` passing — CSRF origin checks, password hashing/throttling, PKCE/state/nonce Google OAuth validation, fail-closed `getGoogleOAuthConfig()`, 7-role RBAC, `/admin/*` route gate)
- `npm run test:cms` -> **PASS** (`8/8` passing — categories, storage magic-byte + SVG XSS blocking, E-Paper completeness, workflow transitions, 7-role API RBAC)
- `npm run test:phase6d` -> **PASS** (`5/5` passing — fail-closed `resolveCmsBackendForPublicRead()` in production mode, bootstrap validation, `robots.txt` staging vs production rules, disk `/uploads/[...key]` handler)
- `npm run test:newsroom` -> **PASS** (`12/12` passing — fail-closed AI keys & `CRON_NOT_CONFIGURED`, SSRF guard, duplicate detection, 7-role Newsroom RBAC)
- `npm run build` -> **PASS** (`90/90` routes generated cleanly with Next.js `16.5.0` Turbopack)

### B. Security & Production Readiness Code Audit (`PASS` on `cacd330`)
- **Auth & `/admin` Protection (`src/proxy.ts`, `src/components/admin/AdminServerAuthGate.tsx`, `src/lib/auth/session.ts`):** Unauthenticated `/admin/*` requests redirect to `/admin/login`; `getServerSession()` fails closed when DB is missing/unavailable; admin routes emit `Cache-Control: no-store, private` and `X-Robots-Tag: noindex, nofollow, noarchive`; session cookies enforce `HttpOnly`, `SameSite=Lax`, and `Secure` in `NODE_ENV=production`.
- **`robots.txt` (`src/app/robots.ts` & `src/lib/seo.ts`):** When `APP_ENV=production` and `SITE_NOINDEX=false`, serves `Allow: /`, `Disallow: ["/admin/", "/api/"]`, and `Sitemap: https://anmolsandesh.org/sitemap.xml`.
- **Health Endpoint (`src/app/api/health/db/route.ts`):** In `NODE_ENV=production`, rejects unauthenticated requests with `403 FORBIDDEN` unless `x-health-token` matches `HEALTH_CHECK_TOKEN`.
- **AI & Cron Disabled Safety (`src/app/api/internal/newsroom/tick/route.ts`, `src/lib/newsroom/ai-generator.ts`):** Without `NEWSROOM_CRON_SECRET`, scheduler ticks return `503 CRON_NOT_CONFIGURED`. Without `GEMINI_API_KEY` (or other AI keys), AI generation fails closed (`hasConfiguredAiEnvKey()` = `false`). Zero non-newsroom routes reference `0003` tables.
- **Empty Production CMS Handling (`src/app/(public)/page.tsx`):** With `INCLUDE_SAMPLE_CONTENT="false"` and `0` live articles, `/` falls back cleanly to `"अभी कोई प्रकाशित मुख्य समाचार उपलब्ध नहीं है"` without runtime crashes (though publishing real content is recommended before or immediately after launch).

### C. Live HTTP Baseline on `https://anmolsandesh.org` (Pre-CMS Build `01a23b3a`)

| Probe URL | HTTP Status | Observed Behavior |
| :--- | :---: | :--- |
| `http://anmolsandesh.org/` | `301` | Redirects to `https://anmolsandesh.org/` (`is_https_redirect_enabled: true`) |
| `https://anmolsandesh.org/` | `200` | Serves old foundation placeholder (`"प्रोजेक्ट फ़ाउंडेशन सक्रिय — AnmolSandesh.org डेवलपमेंट के लिए तैयार है"`) |
| `https://www.anmolsandesh.org/` | `200` | Serves same old foundation placeholder (`01a23b3a`) |
| `https://anmolsandesh.org/news` | `404` | Not present in deployed `01a23b3a` build |
| `https://anmolsandesh.org/epaper` | `404` | Not present in deployed `01a23b3a` build |
| `https://anmolsandesh.org/robots.txt` | `404` | Not present in deployed `01a23b3a` build |
| `https://anmolsandesh.org/sitemap.xml` | `404` | Not present in deployed `01a23b3a` build |
| `https://anmolsandesh.org/admin/login` | `404` | Not present in deployed `01a23b3a` build |
| `https://anmolsandesh.org/admin` | `404` | Not present in deployed `01a23b3a` build |
| `https://anmolsandesh.org/api/health/db` | `404` | Not present in deployed `01a23b3a` build |

Post-deployment HTTP checks for the live `cacd330` CMS routes are **BLOCKED / NOT RUN** because deployment was safely halted at the pre-launch gate.

---

## 6. Exact Blockers & Owner Launch Checklist

### Active Blockers
1. **No Production Database & No Baseline Backup:** `u812583413_anmol_stg` is the only database in Hostinger (`hosting_databases_list`). Production needs its own isolated MySQL/MariaDB database (e.g., `u812583413_anmol_prd`) + initial schema (`0000`–`0002` + Tier-A reference seed + initial Super Admin) + verified `.sql` backup before launch.
2. **Zero Production Environment Variables (`[]`):** `anmolsandesh.org` Node.js environment has no `DATABASE_URL`, `DATA_SOURCE_MODE`, `APP_ENV`, `APP_ORIGIN`, `SITE_NOINDEX`, `INCLUDE_SAMPLE_CONTENT`, `SEED_SAMPLE_DATA`, `MEDIA_STORAGE_ROOT`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `ADMIN_ALLOWED_EMAIL`, `OAUTH_STATE_SECRET`, or `HEALTH_CHECK_TOKEN`.
3. **Production Google OAuth & Super Admin Account:** Google Cloud Console must have a production OAuth client (or verified production redirect URI `https://anmolsandesh.org/api/auth/google/callback`) paired with the production Super Admin user record in the production database.

### Required Resolution Steps Before Deploying `cacd330` to Production
1. **Create Dedicated Production Database (`anmolsandesh.org`):** Create a new MySQL/MariaDB database & user in Hostinger hPanel (e.g., `u812583413_anmol_prd`) assigned to `anmolsandesh.org` — completely separate from `u812583413_anmol_stg`.
2. **Initialize Core Schema Safely + Take Restorable Backup:**
   - Apply core CMS/Auth/E-Paper/Media migrations (`0000_handy_rachel_grey.sql`, `0001_warm_baron_zemo.sql`, `0002_clumsy_meteorite.sql`, plus `drizzle/recovery/0003_robust_black_bird_mariadb_recovery.sql` only if desired — note AI/Cron stay disabled regardless, and core CMS routes never query `0003` tables).
   - Seed **Tier-A reference data only** (`APP_ENV=production`, `NODE_ENV=production`, `SEED_SAMPLE_DATA=false`) and bootstrap the production Super Admin (`db:bootstrap-admin`).
   - Export a verified `.sql` backup in phpMyAdmin immediately after schema/Tier-A setup.
3. **Configure Production Environment Variables in hPanel (`anmolsandesh.org`):**
   - Set `APP_ENV="production"`, `SITE_NOINDEX="false"`, `APP_ORIGIN="https://anmolsandesh.org"`, `DATA_SOURCE_MODE="mysql"`, `DATABASE_URL="<new_prod_mysql_url>"`, `DB_POOL_LIMIT="10"`, `INCLUDE_SAMPLE_CONTENT="false"`, `SEED_SAMPLE_DATA="false"`, `MEDIA_STORAGE_ROOT="/home/u812583413/domains/anmolsandesh.org/media-storage"`, production `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI="https://anmolsandesh.org/api/auth/google/callback"`, `ADMIN_ALLOWED_EMAIL`, `OAUTH_STATE_SECRET`, and `HEALTH_CHECK_TOKEN`.
   - Leave `AI_PROVIDER`, `AI_MODEL`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `CUSTOM_AI_API_KEY`, and `NEWSROOM_CRON_SECRET` **unset**.
4. **Deploy Approved `main` Commit (`cacd330`) & Run Post-Launch Verification:**
   - Trigger Hostinger deployment for `anmolsandesh.org` (`Node 22`, `next`).
   - Verify HTTP `200` on `/`, `/news`, `/epaper`, `/robots.txt` (`Allow: /`, `Disallow: /admin/` & `/api/`), `/sitemap.xml`, `/admin/login`, `307` redirect on unauthenticated `/admin` -> `/admin/login`, `401` on protected APIs, and `200` on `/api/health/db` with `x-health-token` (while unauthenticated `/api/health/db` returns `403`).
