# Anmol Sandesh Digital — Final Production Launch Completion Audit

- **Audit Timestamp:** `2026-12-04T14:32 IST` (`2026-12-04T09:02Z`)
- **Production URL:** `https://anmolsandesh.org` (Build `01a24041-4553-7076-979d-9edd8fd70157`, commit `cacd330`)
- **Staging URL (Isolated):** `https://staging.anmolsandesh.org` (`u812583413_anmol_stg`, `Disallow: /`)
- **Final Verdict:** **`NOT READY`** *(for full operational launch with live editorial CMS, authenticated Super Admin, AI Newsroom, and Cron — while public/infra/security layers are deployed and clean, `0004` DB Tier-A seed + Super Admin bootstrap and hPanel AI/Cron keys remain pending owner execution).*

---

## Audit Matrix (Items 1–10)

| # | Audit Item | Status | Observed Evidence |
| :-: | :--- | :---: | :--- |
| 1 | Inspect `PRODUCTION-LAUNCH-FINAL-REPORT.md` & `0004_anmol_prd_tier_a_and_super_admin.sql` | **PASS** | Inspected both files (`0004` is `60,236` bytes: `START TRANSACTION; ... COMMIT;`, single active `super_admin` `NOT EXISTS` guard, `!OAUTH_NO_PASSWORD!`, `7` roles, `25` permissions, `101` role-permissions, `14` categories, `34` subcategories, `4` ad slots, `1` `site_general`, `0` sample articles/media/epaper). |
| 2 | Migration `0004` Applied to `u812583413_anmol_prd`? | **BLOCKED (Not Executed Yet)** | `GET https://anmolsandesh.org/api/categories` returned `200 {"ok":true,"data":[]}`, `/api/news` & `/api/epaper` returned `totalItems: 0`, and `u812583413_anmol_prd` `disk_usage_mb` remains `5`. Direct execution from Antigravity is blocked (`hosting_databases_list-remote-connections` = `[]`, masked `DATABASE_URL`, no SQL/SSH MCP tool). Safe phpMyAdmin backup + import plan is ready in `PRODUCTION-LAUNCH-FINAL-REPORT.md`. |
| 3 | Super Admin Creation, Google OAuth Login, Session, Logout & Server RBAC | **PASS** (Code & OAuth Start) / **BLOCKED** (Live Auth E2E) | `GET /api/auth/google` returns `302` to `https://accounts.google.com/o/oauth2/v2/auth` (`redirect_uri=https://anmolsandesh.org/api/auth/google/callback`, PKCE `S256`, `hasClientId: true`). Live login/session/logout blocked until `0004` creates the Super Admin row (`digital.anmolsandesh@gmail.com`) and owner completes Google 2FA sign-in. Server RBAC (`16/16` `test:auth`) and `/admin` -> `307 /admin/login?next=%2Fadmin` verified. |
| 4 | Prod Env Vars, DB Connection, Persistent Media Storage & Upload/Serve/Delete | **PASS** (Env, DB Connectivity & Storage Tests) / **BLOCKED** (Live Prod Upload) | `20` masked keys active on `anmolsandesh.org` (`u812583413_anmol_prd`, `srv2204.hstgr.io:3306`, `MEDIA_STORAGE_ROOT=/home/u812583413/domains/anmolsandesh.org/media-storage`). Live MySQL reads (`200` on `/api/categories`, `/api/news`, `/api/epaper`) confirm working DB connectivity; `test:cms` (`8/8`) & `test:phase6d` (`5/5`) verify local-disk upload/serve/delete & SVG block. Live prod upload blocked without authenticated Super Admin session. |
| 5 | Investigation of `/api/health/db` `HTTP 403` | **PASS (Expected Security Protection)** | Inspected `src/app/api/health/db/route.ts:5-36` and confirmed `HEALTH_CHECK_TOKEN` is configured in Hostinger env vars (`********`). In `NODE_ENV=production`, unauthenticated `GET /api/health/db` intentionally rejects with `403 FORBIDDEN` (`{"ok":false,"error":{"code":"FORBIDDEN","message":"Database diagnostics endpoint is restricted in production."}}`) unless the `x-health-token` header matches `HEALTH_CHECK_TOKEN`. **Not a configuration error.** |
| 6 | Gemini AI Configuration & Draft-Only AI Generation | **BLOCKED** | `hosting_nodejs_list-environment-variables` (`anmolsandesh.org`) shows `20` keys only — `AI_PROVIDER`, `AI_MODEL`, and `GEMINI_API_KEY` are absent. MCP `replace-environment-variables` cannot be used without erasing masked `DB_*`/`OAuth` secrets, so owner hPanel UI entry is required. Fail-closed AI guards (`12/12` `test:newsroom`, `307` `/admin/ai-newsroom`, `401` `/api/newsroom/*`) **PASS**. |
| 7 | Hostinger Cron Job (`*/15 * * * *`) & Scheduler Tick | **BLOCKED** | `POST https://anmolsandesh.org/api/internal/newsroom/tick` returns `503 CRON_NOT_CONFIGURED` (`NEWSROOM_CRON_SECRET` unset in hPanel) and `hosting_cron-jobs_list` (`u812583413`) is `[]`. Cannot configure live authenticated cron until `NEWSROOM_CRON_SECRET` is saved in hPanel UI. |
| 8 | Public Website, E-Paper, SEO, Sitemap, `robots.txt`, PWA, Admin Access & Mobile QA | **PASS** (HTTP, SEO & PWA) / **BLOCKED** (Mobile Browser QA) | Verified live `200`: `/`, `/news`, `/epaper`, `/robots.txt` (`Allow: /`, `Disallow: /admin/`, `Disallow: /api/`), `/sitemap.xml`, `/manifest.webmanifest`, `/icons/icon-192.png`, `/icons/icon-512.png`, `/admin/login` (`X-Robots-Tag: noindex, nofollow, noarchive`); `/admin` -> `307`. Live visual/mobile Chrome QA **BLOCKED** (`DevToolsActivePort` `ENOENT`). |
| 9 | Lint, TypeScript, All Tests & Production Build | **PASS** | `npm run lint` (`0` errors), `npx tsc --noEmit` (`0` errors), `test:auth` (`16/16`), `test:cms` (`8/8`), `test:phase6d` (`5/5`), `test:newsroom` (`12/12`) — **`41/41`** tests passing (`0` failed, `0` skipped) — and `npm run build` (`90/90` routes). |
| 10 | Runtime Logs & Staging/Production Isolation | **PASS** | `hosting_nodejs_runtime-logs` (`period: "1d"`, `17` lines) shows clean Next.js `16.5.0` boots and two normal 300s idle exits (`lsnode: no request in 300 seconds, exit.`), with **0** DB/application runtime errors. `u812583413_anmol_stg` (`6 MB`), `https://staging.anmolsandesh.org/robots.txt` (`Disallow: /`, `X-Robots-Tag: noindex, nofollow, noarchive`), and DNS (`6` records) remain untouched. |

---

## Remaining Owner Actions Required to Reach `READY FOR PUBLIC LAUNCH`

1. **Take Pre-Seed Backup & Import `0004` in phpMyAdmin (`u812583413_anmol_prd`):**
   - Export `.sql` backup of `u812583413_anmol_prd` (`Export -> Quick -> SQL -> Go`).
   - Import [`drizzle/production/0004_anmol_prd_tier_a_and_super_admin.sql`](../../drizzle/production/0004_anmol_prd_tier_a_and_super_admin.sql) and verify summary (`roles=7`, `permissions=25`, `role_permissions=101`, `categories=14`, `subcategories=34`, `ad_slots=4`, `site_settings=1`, `users=1`, `articles=0`, `epaper=0`).
2. **Add 4 Missing Env Vars in Hostinger hPanel UI (`anmolsandesh.org -> Node.js -> Environment Variables`):**
   - Add without overwriting the existing 20 variables: `AI_PROVIDER=gemini`, `AI_MODEL=gemini-2.5-flash`, `GEMINI_API_KEY`, `NEWSROOM_CRON_SECRET`, then restart the app.
3. **Create Cron Job in Hostinger hPanel (`*/15 * * * *`):**
   - `curl -sS -X POST -H "Authorization: Bearer <NEWSROOM_CRON_SECRET>" https://anmolsandesh.org/api/internal/newsroom/tick`
4. **Complete Authenticated Browser & Content Verification:**
   - Sign in at `https://anmolsandesh.org/admin/login` (`digital.anmolsandesh@gmail.com`), verify session/logout/unauthorized-reject, upload a test image (`/uploads/...`), publish initial news & E-Paper content, trigger one controlled RSS fetch + Gemini AI draft (verifying `pending_review` / draft-only behavior), and inspect desktop + mobile views.
