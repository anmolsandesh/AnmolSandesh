# Phase 8D — Step 4: Owner Blocker Resolution Report

**Project:** Anmol Sandesh Digital  
**Staging URL:** `https://staging.anmolsandesh.org`  
**Target Database:** `u812583413_anmol_stg` (`srv2204.hstgr.io:3306`)  
**Previous Reports:** `docs/reports/PHASE-8D-STEP-1-FINAL-VERIFICATION.md`, `docs/reports/PHASE-8D-STEP-2-CRON-VERIFICATION.md`, `docs/reports/PHASE-8D-STEP-3-STAGING-ACCEPTANCE-REPORT.md`  
**Verification Window:** `2026-12-04T03:25:29Z` – `2026-12-04T03:26:25Z` (`08:55` – `08:56 IST`)  

---

## Executive Summary (`PASS` / `BLOCKED` / `NOT RUN`)

| Blocker / Check Area | Status | Reason & Hostinger Integration Capability Check |
| :--- | :--- | :--- |
| 1. Database Backup & Migration `0003` (`u812583413_anmol_stg`) | **BLOCKED** | Hostinger MCP offers `hosting_databases_phpmyadmin-link`, `list`, and `list-remote-connections` (`[]`), but **no** backup export API and **no** SQL execution tool; `DATABASE_URL` is masked. Unbacked migration safely withheld. |
| 2. Gemini Env Vars (`AI_PROVIDER`, `AI_MODEL`, `GEMINI_API_KEY`) | **BLOCKED** | `hosting_nodejs_replace-environment-variables` replaces **all** variables (erasing omitted keys), while `hosting_nodejs_list-environment-variables` masks all 14 existing secrets (`********`), `hosting_files_website-content` blocks reading credential files, and `GEMINI_API_KEY` was not supplied by owner. |
| 3. `NEWSROOM_CRON_SECRET` & Hostinger Cron (`*/15 * * * *`) | **BLOCKED** | `NEWSROOM_CRON_SECRET` cannot be safely injected via `replace-environment-variables` without erasing the 14 existing masked staging variables; `hosting_cron-jobs_list` returned `[]` (`03:25:44Z`), and `POST /api/internal/newsroom/tick` returned `503 CRON_NOT_CONFIGURED` (`03:26:05Z`). |
| 4. Live Acceptance (DB, Gemini, Tick, Authenticated Browser QA) | **NOT RUN / BLOCKED** | Blocked by #1–#3 above and Chrome DevTools disconnection (`DevToolsActivePort` ENOENT at `03:26:25Z`). |
| 5. Staging Runtime Health, Auth Gates & Engine Verification | **PASS** | Runtime logs (`03:25:55Z`) show clean `1.7ms` Next.js 16.5.0 boot; live HTTP (`03:26:05Z`): `/` `200`, `/robots.txt` `200`, `/admin/ai-newsroom` `307`, `/api/newsroom/dashboard` `401`, `/api/internal/newsroom/tick` `503`. Regression suite & build (`03:15:09Z`): 41/41 tests & 90/90 routes passed (no code modified since). |

---

## Detailed Findings by Blocker

### 1. Staging Database Migration (`u812583413_anmol_stg`) — **BLOCKED**
- **Hostinger Integration Check:**
  - `hosting_databases_list` confirmed `u812583413_anmol_stg` on `srv2204.hstgr.io:3306` (`5 MB`).
  - `hosting_databases_list-remote-connections` at `2026-12-04T03:25:52Z` returned `[]`.
  - Audited all Hostinger MCP tools: no `backup` or `execute sql` endpoint exists; only `hosting_databases_phpmyadmin-link` (interactive browser sign-on link) is available.
- **Safety Decision:** Did **not** create remote MySQL rules, modify database passwords, guess `DATABASE_URL`, or run an unbacked migration.

#### Exact Owner Steps in phpMyAdmin:
1. Open **Hostinger hPanel → Databases → Management → Enter phpMyAdmin** for `u812583413_anmol_stg`.
2. **Take Restorable Backup First:** Select `u812583413_anmol_stg` → **Export → Quick → SQL → Export**, save locally, and confirm the `.sql` file is complete and non-empty.
3. **Inspect Existing Tables & Migration State (SQL tab):**
   ```sql
   SHOW TABLES WHERE Tables_in_u812583413_anmol_stg IN (
     'rss_sources','rss_fetch_runs','imported_articles',
     'imported_article_duplicates','ai_provider_configs',
     'ai_generation_jobs','ai_generation_results'
   );
   SELECT * FROM `__drizzle_migrations` ORDER BY `created_at` DESC;
   ```
4. **Apply Migration `0003` Only If Missing:** If those 7 tables do not exist yet, go to **Import** and import `drizzle/0003_robust_black_bird.sql` once, then re-run `SHOW TABLES` and verify foreign keys/indexes.

---

### 2. Gemini AI Environment Configuration — **BLOCKED**
- **Checked at `2026-12-04T03:25:41Z`** via `hosting_nodejs_list-environment-variables` (`u812583413`, `staging.anmolsandesh.org`):
  - Existing 14 variables preserved untouched: `APP_ENV`, `SITE_NOINDEX`, `DATA_SOURCE_MODE`, `DATABASE_URL`, `DB_POOL_LIMIT`, `APP_ORIGIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `ADMIN_ALLOWED_EMAIL`, `INCLUDE_SAMPLE_CONTENT`, `SEED_SAMPLE_DATA`, `MEDIA_STORAGE_ROOT`, `HEALTH_CHECK_TOKEN` (all values masked `********`).
  - Missing: `AI_PROVIDER`, `AI_MODEL`, `GEMINI_API_KEY`.
- **Why Not Added Automatically via MCP:** `hosting_nodejs_replace-environment-variables` deletes any variable omitted from the payload, and masked values (`********`) cannot be passed back without corrupting staging secrets (`DATABASE_URL`, Google OAuth). Note also that `src/lib/newsroom/repository.ts` already defaults to `provider: "gemini"` and `modelName: "gemini-2.5-flash"` when unset.

#### Exact Owner Steps in Hostinger hPanel:
1. Open **Hostinger hPanel → Websites → `staging.anmolsandesh.org` → Node.js → Environment Variables**.
2. Add (without removing or changing any of the 14 existing variables):
   - `AI_PROVIDER` = `gemini`
   - `AI_MODEL` = `gemini-2.5-flash`
   - `GEMINI_API_KEY` = `<your-secret-gemini-api-key>` *(do not paste real secrets into public logs; save directly in hPanel)*

---

### 3. Cron Configuration (`NEWSROOM_CRON_SECRET` & `*/15 * * * *`) — **BLOCKED**
- **Checked at `2026-12-04T03:25:44Z`** (`hosting_cron-jobs_list`) and `2026-12-04T03:26:05Z` (`POST /api/internal/newsroom/tick`):
  - `hosting_cron-jobs_list` returned `[]`.
  - `POST https://staging.anmolsandesh.org/api/internal/newsroom/tick` returned `503 CRON_NOT_CONFIGURED`.
- **Safety Decision:** Hostinger cron creation (`hosting_cron-jobs_create`) was **withheld** until `NEWSROOM_CRON_SECRET` is configured in hPanel alongside the other env vars and the staging Node.js app is restarted.

#### Exact Owner Steps in Hostinger hPanel:
1. In the same **Node.js → Environment Variables** panel for `staging.anmolsandesh.org`, add:
   - `NEWSROOM_CRON_SECRET` = `<a strong 32+ character random token>`
2. Click **Save** and **Restart** on the staging Node.js application, and verify `POST https://staging.anmolsandesh.org/api/internal/newsroom/tick` (without token) changes from `503` to `401 UNAUTHORIZED`.
3. In **Hostinger hPanel → Advanced → Cron Jobs** (for account `u812583413`), create a custom cron job on schedule **`*/15 * * * *`**:
   ```sh
   curl -fsS -X POST "https://staging.anmolsandesh.org/api/internal/newsroom/tick" -H "Authorization: Bearer <NEWSROOM_CRON_SECRET>" -H "Content-Type: application/json" -d "{}"
   ```
   *(Or, once `NEWSROOM_CRON_SECRET` is saved and verified returning `401` on unauthorized requests, let the agent register the cron schedule if desired.)*

---

### 4. Live Acceptance & Browser QA Status — **BLOCKED / NOT RUN**
- **Runtime & HTTP Gates (`PASS` at `03:25:55Z` – `03:26:05Z`):**
  - `hosting_nodejs_runtime-logs`: clean Next.js `16.5.0` starts (`1.7ms`), zero application errors.
  - `GET /` → `200`, `GET /robots.txt` → `200`, `GET /admin/ai-newsroom` → `307`, `GET /api/newsroom/dashboard` → `401`.
- **Authenticated Browser QA (`BLOCKED` at `03:26:25Z`):** Chrome DevTools MCP failed with `DevToolsActivePort` ENOENT (`C:\Users\pc\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`) and no active Google OAuth session was available.
- **Required Owner Steps for Live Browser QA:**
  1. Start Google Chrome, open `chrome://inspect/#remote-debugging`, and enable remote debugging.
  2. Open `https://staging.anmolsandesh.org/admin/login` and sign in via Google OAuth using `digital.anmolsandesh@gmail.com`.

---

## Regression & Build Status
- No application source files were changed in Step 4.
- Latest verified run (`2026-12-04T03:14:42Z` – `03:15:09Z` from Step 3): `npm run lint` (`0` errors), `npx tsc --noEmit` (`0` errors), `test:auth` (`16/16`), `test:cms` (`8/8`), `test:phase6d` (`5/5`), `test:newsroom` (`12/12`), `npm run build` (`90/90` routes) — all **PASS**.

## Strict Restrictions Confirmation
- Confirmed: Production (`https://anmolsandesh.org`), production database, DNS records, existing staging secrets, and GitHub `main` (`cacd330d01638138bf9ce496835ea18fdc879929`) were **not** modified, and no production deployment was started.
