# Anmol Sandesh Digital — Production Launch & Remaining Tasks Completion Report

- **Production URL:** `https://anmolsandesh.org` (`www.anmolsandesh.org` also active)
- **Staging URL (Isolated):** `https://staging.anmolsandesh.org`
- **Repository & Branch:** `https://github.com/anmolsandesh/AnmolSandesh.git` (`main`)
- **Deployed Commit SHA:** `cacd330d01638138bf9ce496835ea18fdc879929` (`cacd330`)
- **Production Deployment UUID:** `01a24041-4553-7076-979d-9edd8fd70157` (`state: completed`, `2026-12-04T08:52:29Z` – `08:53:07Z`, `34.5s`)
- **Rollback Build UUID:** `01a24019-e54c-7033-b260-d4ec6ebb34eb` (plus owner baseline `.sql` backup of `u812583413_anmol_prd`)
- **Last Re-Verified:** `2026-12-04T14:27 IST` (No duplicate deployment performed; `cacd330` preserved live)
- **Overall Launch Status:** **`PLATFORM DEPLOYED & OPERATIONAL AT INFRA/PUBLIC LEVEL / BLOCKED ON OWNER DB SEED + HPANEL AI/CRON KEYS FOR FULL ADMIN & NEWSROOM E2E`**

### Finalization Task Scorecard (`PASS` / `FAIL` / `BLOCKED`)

| Finalization Area | Status | Verified Evidence (`2026-12-04T14:27 IST`) |
| :--- | :---: | :--- |
| 1. Super Admin & Database (`0004` Execution & Verification) | **BLOCKED** | `GET https://anmolsandesh.org/api/categories` returned `200 {"ok":true,"data":[]}` and `disk_usage_mb` remains `5 MB`, proving `0004` has **not** run yet on `u812583413_anmol_prd`. `0004_anmol_prd_tier_a_and_super_admin.sql` inspected and verified idempotent (`START TRANSACTION; ... COMMIT;`, single-admin guard, zero sample articles/media/epaper). Direct execution blocked (remote MySQL `[]`, masked `DATABASE_URL`, no SQL/SSH MCP). |
| 2. Google OAuth (Config vs Authenticated Login E2E) | **PASS** (Config & Start) / **BLOCKED** (Live Auth E2E) | `20` masked keys include `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `ADMIN_ALLOWED_EMAIL`, `OAUTH_STATE_SECRET`; `GET /api/auth/google` returns `302` to Google OAuth with `https://anmolsandesh.org/api/auth/google/callback` + PKCE `S256`. Authorized login/session/logout/unauthorized-reject blocked until `0004` creates the Super Admin row and owner signs in via Google 2FA. |
| 3. Gemini AI Newsroom | **BLOCKED** | `AI_PROVIDER`, `AI_MODEL`, and `GEMINI_API_KEY` are not in Hostinger env vars (`20` keys only). Adding via MCP `replace-environment-variables` is unsafe (overwrites masked `DB_*`/`OAuth` secrets). Safety guards (`307` `/admin/ai-newsroom`, `401` `/api/newsroom/*`, `12/12` `test:newsroom`) **PASS**. |
| 4. Cron Automation (`*/15 * * * *`) | **BLOCKED** | `POST /api/internal/newsroom/tick` returns `503 CRON_NOT_CONFIGURED`; `hosting_cron-jobs_list` is `[]`. Blocked until owner sets `NEWSROOM_CRON_SECRET` in hPanel UI and creates the `*/15 * * * *` cron job. |
| 5. Final Production Acceptance (Public/SEO/Security vs Write CMS & Browser QA) | **PASS** (Public, SEO, Security, DB Read, `41/41` Tests) / **BLOCKED** (Write CMS, Media Upload, Browser QA) | Public routes (`/`–`/category/desh`), `robots.txt`, `sitemap.xml`, `/admin*` `307`, `/api/health/db` `403`, `/api/categories` & `/api/news` MySQL reads (`200`), and staging `Disallow: /` **PASS**; authenticated CMS/media CRUD and DevTools browser QA (`DevToolsActivePort` `ENOENT`) **BLOCKED**. |

---

## 1. Production Deployment Status (`PASS`)

- Verified `git status -sb` (`HEAD == origin/main` = `cacd330`, `0` modified tracked files).
- Cleaned local build cache (`.next`, `tsconfig.tsbuildinfo`) and deployed clean codebase via `hosting_deploy` (`type: "nodejs"`, `nodeVersion: 22`, `appType: "next"`, `outputDirectory: ".next"`, `buildScript: "build"`, `packageManager: "npm"`, `runtime: "node"`).
- Hostinger Build `01a24041-4553-7076-979d-9edd8fd70157` completed cleanly in `34.5s`, compiled **90/90** App Router pages & API routes + Proxy middleware, loaded `.env`, switched `"current"`, and restarted the Node.js server in `0.1s`.
- `hosting_nodejs_runtime-logs` (`period: "1h"`, `15` lines since `08:53:08Z`) confirms clean `▲ Next.js 16.5.0` boots with zero startup or database errors.
- DNS (`6` records), SSL (`hssl`, lifetime, HTTPS redirect active), CDN (`is_enabled: true`), and `.htaccess` Passenger configuration remain intact.

---

## 2. Production Database & Migration Status (`PASS` Schema & Live Connectivity / `BLOCKED` Tier-A Seed & Bootstrap Execution)

- **Active Database:** `u812583413_anmol_prd` (`user: u812583413_anmol_prd`, `srv2204.hstgr.io:3306`, `disk_usage_mb: 5`), isolated from `u812583413_anmol_stg` (`6 MB`, untouched).
- **Schema:** Owner already imported [`drizzle/production/0000_0003_anmol_prd_mariadb_init.sql`](../../drizzle/production/0000_0003_anmol_prd_mariadb_init.sql) (`40` app tables, `80` FKs, `37` secondary indexes, `22` unique constraints, `4` migration rows) and secured a baseline `.sql` backup.
- **Live MySQL Connectivity Verified Post-Deploy:** Because `resolveCmsBackendForPublicRead()` in `NODE_ENV=production` fails closed (`503`) unless MySQL is connected, live `HTTP 200` responses from `https://anmolsandesh.org/api/categories` (`data: []`), `/api/news` (`totalItems: 0`), `/api/epaper` (`totalItems: 0`), and `/api/breaking-news` (`data: []`) prove the live Next.js app is actively connected to `u812583413_anmol_prd`.
- **Remaining Gap (`Tier-A Seed + Google Super Admin`):** `api/categories` returned `[]` (`0` rows), confirming Tier-A seed and Super Admin bootstrap have not yet been imported. Because Hostinger MCP has no SQL/SSH runner and remote MySQL (`[]`) is closed, generated a 1-click phpMyAdmin script **[`drizzle/production/0004_anmol_prd_tier_a_and_super_admin.sql`](../../drizzle/production/0004_anmol_prd_tier_a_and_super_admin.sql)** (`60,236` bytes, verified via `build_tier_a_sql.mts`: `7` roles, `25` permissions, `101` role-permission mappings, `14` categories, `34` subcategories, `4` ad slots, `1` `site_general`, and `1` idempotent Google-only `super_admin` `digital.anmolsandesh@gmail.com` with `!OAUTH_NO_PASSWORD!` and `auth.admin.bootstrapped` audit row; zero sample articles/media/epaper).

---

## 3. Environment & OAuth Status (`PASS` Core, DB & Google OAuth / `BLOCKED` AI & Cron Keys)

- Verified via `hosting_nodejs_list-environment-variables` (`anmolsandesh.org`): all **`20`** base, MySQL, storage, health, and Google OAuth keys are active (`APP_ENV`, `SITE_NOINDEX`, `APP_ORIGIN`, `DATA_SOURCE_MODE`, `DB_POOL_LIMIT`, `INCLUDE_SAMPLE_CONTENT`, `SEED_SAMPLE_DATA`, `MEDIA_STORAGE_ROOT`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `ADMIN_ALLOWED_EMAIL`, `OAUTH_STATE_SECRET`, `HEALTH_CHECK_TOKEN`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DATABASE_URL` — values masked `********`).
- **Live Google OAuth Start Endpoint Verified (`GET https://anmolsandesh.org/api/auth/google`):** Returned **`HTTP 302`** redirecting to `https://accounts.google.com/o/oauth2/v2/auth` with `hasClientId: true`, `redirectUri: "https://anmolsandesh.org/api/auth/google/callback"`, `scope: "openid email profile"`, and `codeChallengeMethod: "S256"`. *(Secrets/client ID not printed.)*
- **Not Added via MCP (Preservation Guard):** `AI_PROVIDER`, `AI_MODEL`, `GEMINI_API_KEY`, and `NEWSROOM_CRON_SECRET` were intentionally **not** written via `hosting_nodejs_replace-environment-variables` because that MCP endpoint is a destructive full replace and would erase existing masked `DB_PASSWORD`, `DATABASE_URL`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`.

---

## 4. AI Newsroom & Gemini Status (`PASS` Fail-Closed Safety & Unit Tests / `BLOCKED` Live Production Gemini E2E)

- **Code & Fail-Closed Live Verification:**
  - `GET /admin/ai-newsroom` -> **`307`** redirect to `/admin/login?next=%2Fadmin%2Fai-newsroom`.
  - `GET /api/newsroom/dashboard` & `/api/newsroom/sources` (unauthenticated) -> **`401 UNAUTHENTICATED`**.
  - `test:newsroom` (`12/12` passing): RSS 2.0/Atom parser, URL normalization, HTML feed discovery, multi-signal duplicate detection, content extraction, SSRF guard, untrusted-input isolation, 13-field AI output schema, draft-only persistence (no auto-publish/auto-approve), scheduler backoff, cron HMAC/replay auth, and 7-role RBAC.
- **Live Gemini Generation & Live RSS Ingestion (`BLOCKED`):** Requires `AI_PROVIDER="gemini"`, `AI_MODEL="gemini-2.5-flash"`, and a production `GEMINI_API_KEY` added in Hostinger hPanel UI, plus owner Google OAuth browser login after importing `0004_anmol_prd_tier_a_and_super_admin.sql`.

---

## 5. Cron Job Status (`BLOCKED` Pending `NEWSROOM_CRON_SECRET` in hPanel)

- `POST https://anmolsandesh.org/api/internal/newsroom/tick` -> **`HTTP 503 CRON_NOT_CONFIGURED`** (confirms fail-closed guard while `NEWSROOM_CRON_SECRET` is unset).
- `hosting_cron-jobs_list` (`u812583413`) -> **`[]`**. Creating a `*/15 * * * *` Hostinger cron job without `NEWSROOM_CRON_SECRET` configured in hPanel would fail on every tick with `503`. Add `NEWSROOM_CRON_SECRET` in hPanel UI first, then schedule `*/15 * * * *` calling `POST https://anmolsandesh.org/api/internal/newsroom/tick` with `Authorization: Bearer <NEWSROOM_CRON_SECRET>`.

---

## 6. CMS, E-Paper & Media Status (`PASS` Public Endpoints & Tests / `BLOCKED` Authenticated Live Admin CRUD)

- Live public CMS endpoints respond cleanly with `HTTP 200` against `u812583413_anmol_prd`: `/api/categories` (`[]`), `/api/news` (`[]`), `/api/epaper` (`[]`), `/api/breaking-news` (`[]`), `/api/settings` (`200`).
- Homepage (`https://anmolsandesh.org/`, `109,518` bytes) renders clean Hindi UI (`<html lang="hi">`, `"अनमोल संदेश"` branding, zero sample-content banner, clean empty-CMS message `"अभी कोई प्रकाशित मुख्य समाचार उपलब्ध नहीं है"`).
- `test:cms` (`8/8`) and `test:phase6d` (`5/5`) verify category/subcategory rules, E-Paper workflows, `MEDIA_STORAGE_ROOT` path confinement, magic-byte MIME validation, SVG `403` XSS block, and `/uploads/[...key]` serving. Live authenticated article publish, media upload, and E-Paper creation await importing `0004_anmol_prd_tier_a_and_super_admin.sql` and owner browser login.

---

## 7. Security & Authentication Status (`PASS`)

- `https://anmolsandesh.org/admin`, `/admin/dashboard`, `/admin/ai-newsroom` -> **`307`** redirect to `/admin/login`.
- `https://anmolsandesh.org/admin/login` -> **`200`** with `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store, private`.
- `https://anmolsandesh.org/api/health/db` (unauthenticated) -> **`403 FORBIDDEN`**.
- `https://anmolsandesh.org/robots.txt` -> **`200`**: `Allow: /`, `Disallow: /admin/`, `Disallow: /api/`, `Sitemap: https://anmolsandesh.org/sitemap.xml`.
- `https://anmolsandesh.org/sitemap.xml` -> **`200`** (`12` URLs, `0` staging leaks).
- Staging Isolation: `https://staging.anmolsandesh.org/` (`200`) still returns `X-Robots-Tag: noindex, nofollow, noarchive` and `robots.txt` returns `Disallow: /`.

---

## 8. Public URL HTTP & Browser QA Verification

### Live Production HTTP Checks (Executed Post-Deploy)
| URL | Method | Status | Notes |
| :--- | :---: | :---: | :--- |
| `https://anmolsandesh.org/` | `GET` | **200** | Clean HTML (`109,518` bytes, `lang="hi"`, `0` staging leaks) |
| `https://www.anmolsandesh.org/` | `GET` | **200** | Clean HTML |
| `https://anmolsandesh.org/news` | `GET` | **200** | News archive route active |
| `https://anmolsandesh.org/epaper` | `GET` | **200** | Digital E-Paper route active |
| `https://anmolsandesh.org/search` | `GET` | **200** | Search route active |
| `https://anmolsandesh.org/videos` | `GET` | **200** | Videos page active |
| `https://anmolsandesh.org/photos` | `GET` | **200** | Photos page active |
| `https://anmolsandesh.org/info/about` | `GET` | **200** | Editorial info page active |
| `https://anmolsandesh.org/category/desh` | `GET` | **200** | Category route active |
| `https://anmolsandesh.org/robots.txt` | `GET` | **200** | `Allow: /`, `Disallow: /admin/` & `/api/` |
| `https://anmolsandesh.org/sitemap.xml` | `GET` | **200** | Valid XML (`12` initial URLs, prod origin) |
| `https://anmolsandesh.org/manifest.webmanifest` | `GET` | **200** | PWA manifest active |
| `https://anmolsandesh.org/admin/login` | `GET` | **200** | Google OAuth sign-in UI + `noindex` + `no-store` |
| `https://anmolsandesh.org/admin` | `GET` | **307** | Redirects to `/admin/login?next=%2Fadmin` |
| `https://anmolsandesh.org/admin/dashboard` | `GET` | **307** | Redirects to `/admin/login` |
| `https://anmolsandesh.org/admin/ai-newsroom` | `GET` | **307** | Redirects to `/admin/login?next=%2Fadmin%2Fai-newsroom` |
| `https://anmolsandesh.org/api/auth/google` | `GET` | **302** | Redirects to Google OAuth with prod callback & PKCE `S256` |
| `https://anmolsandesh.org/api/health/db` | `GET` | **403** | Restricted in production without `x-health-token` |
| `https://anmolsandesh.org/api/newsroom/dashboard` | `GET` | **401** | Unauthenticated rejection |
| `https://anmolsandesh.org/api/internal/newsroom/tick` | `POST` | **503** | `CRON_NOT_CONFIGURED` fail-closed |

### Browser QA (`browser` subagent — `BLOCKED`)
- **Result:** **BLOCKED** — Chrome DevTools MCP failed to connect (`ENOENT: no such file or directory, open 'C:\Users\pc\AppData\Local\Google\Chrome\User Data\DevToolsActivePort'`). Not fabricated. Owner must enable `chrome://inspect/#remote-debugging` in Chrome to allow automated visual inspection.

---

## 9. Lint, TypeScript, Tests & Build Results (`PASS`)

Executed cleanly after all local file creation (`0` failures, `0` skipped):
- `npm run lint` (`eslint`): **PASS** (`0` errors)
- `npx tsc --noEmit`: **PASS** (`0` errors)
- `npm run test:auth`: **PASS** (`16/16` passing)
- `npm run test:cms`: **PASS** (`8/8` passing)
- `npm run test:phase6d`: **PASS** (`5/5` passing)
- `npm run test:newsroom`: **PASS** (`12/12` passing)
- `npm run build` (`next build`): **PASS** (`90/90` static/partial-prerender/dynamic routes built)

---

## 10. Exact Remaining Owner Actions (Zero Terminal Commands Required)

1. **Backup & Import Tier-A Reference Data + Google Super Admin in Hostinger phpMyAdmin (`u812583413_anmol_prd`):**
   - First, select **`u812583413_anmol_prd`** -> **Export -> Quick -> SQL -> Go** to take a fresh pre-seed backup.
   - Next, click **Import** on **`u812583413_anmol_prd`** and upload [`drizzle/production/0004_anmol_prd_tier_a_and_super_admin.sql`](../../drizzle/production/0004_anmol_prd_tier_a_and_super_admin.sql).
   - Confirm the final summary outputs: `roles_cnt=7`, `permissions_cnt=25`, `role_permissions_cnt=101`, `categories_cnt=14`, `subcategories_cnt=34`, `ad_slots_cnt=4`, `site_settings_cnt=1`, `users_cnt=1`, `articles_cnt=0`, `epaper_cnt=0` (and verify `SELECT email, password_hash FROM users;` shows only `digital.anmolsandesh@gmail.com` with `!OAUTH_NO_PASSWORD!`).
2. **Add Production AI & Cron Environment Variables in Hostinger hPanel UI (`anmolsandesh.org -> Node.js -> Environment Variables`):**
   - Add **without overwriting the existing 20 variables**:
     - `AI_PROVIDER` = `gemini`
     - `AI_MODEL` = `gemini-2.5-flash`
     - `GEMINI_API_KEY` = `<your_production_gemini_api_key>`
     - `NEWSROOM_CRON_SECRET` = `<unique_32+_char_production_secret>`
   - Restart the Node.js application in hPanel.
3. **Create Production Cron Job in Hostinger hPanel -> Cron Jobs (`*/15 * * * *`):**
   - Command: `curl -sS -X POST -H "Authorization: Bearer <NEWSROOM_CRON_SECRET>" https://anmolsandesh.org/api/internal/newsroom/tick`
4. **Browser Login & Live Editorial / AI Smoke Test:**
   - Sign in at `https://anmolsandesh.org/admin/login` with Google (`digital.anmolsandesh@gmail.com`), publish your first real article & E-Paper, test a media upload (confirming `/uploads/...` persists), and test one RSS ingestion + Gemini AI draft generation in `/admin/ai-newsroom` (keeping editorial review manual).

---

## 11. Rollback Readiness

- **Application Rollback:** Hostinger keeps previous deployment archive/build **`01a24019-e54c-7033-b260-d4ec6ebb34eb`** (`01a23b3a` also recorded), and git history remains intact on `cacd330`.
- **Database Rollback:** Owner holds the verified pre-seed baseline `.sql` export of `u812583413_anmol_prd`. Staging (`staging.anmolsandesh.org` / `u812583413_anmol_stg`) remains completely separate and unaffected.
