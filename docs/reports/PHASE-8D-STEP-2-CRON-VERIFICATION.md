# Phase 8D — Step 2: Staging Cron Automation & Scheduler Verification

**Project:** Anmol Sandesh Digital  
**Staging URL:** `https://staging.anmolsandesh.org`  
**Internal Endpoint:** `POST https://staging.anmolsandesh.org/api/internal/newsroom/tick`  
**Required Schedule:** `*/15 * * * *`  
**Verification Window:** `2026-12-04T03:08:43Z` – `2026-12-04T03:09:30Z` (`08:38` – `08:39 IST`)  

---

## Classification Summary

| Verification Item | Status | Observed Evidence |
| :--- | :--- | :--- |
| 1. Scheduler & `/api/internal/newsroom/tick` Code Audit | **PASS** | Inspected `scheduler.ts`, `tick/route.ts`, `repository.ts`: timing-safe auth, replay check, stale-lock recovery, idempotency, due-only source selection. |
| 2. Staging `NEWSROOM_CRON_SECRET` Verification | **BLOCKED** | Checked `hosting_nodejs_list-environment-variables` at `03:08:53Z`: `NEWSROOM_CRON_SECRET` is not configured. |
| 3. Live Staging Fail-Closed & Method Gate Verification | **PASS** | At `03:09:06Z`: `POST` (no header) → `503 CRON_NOT_CONFIGURED`, `POST` (invalid Bearer) → `503 CRON_NOT_CONFIGURED`, `GET` → `405`. |
| 4. Hostinger Cron Job Creation (`*/15 * * * *`) | **BLOCKED** | Checked `hosting_cron-jobs_list` at `03:09:02Z`: returned `[]`. Withheld because `NEWSROOM_CRON_SECRET` is unset. |
| 5. Live Authorized Tick & Scheduled Execution History | **NOT RUN** | Blocked until `NEWSROOM_CRON_SECRET` + Migration `0003` + Cron job are configured. |
| 6. Lint, TypeScript, Newsroom/CMS Tests & Build | **PASS** | `03:09:07Z`–`03:09:29Z`: `lint` (`0`), `tsc --noEmit` (`0`), `test:newsroom` (`12/12`), `test:cms` (`8/8`), `npm run build` (`90/90`). |

---

## 1. Scheduler & Endpoint Architecture Audit (`PASS`)
- **`src/lib/newsroom/scheduler.ts`:**
  - `verifyCronRequest()` fails closed with `503 CRON_NOT_CONFIGURED` when `NEWSROOM_CRON_SECRET` is empty/unset.
  - Compares `Authorization: Bearer <token>` or `x-cron-secret` against `NEWSROOM_CRON_SECRET` using constant-time `crypto.timingSafeEqual`, returning `401 UNAUTHORIZED` on missing or mismatched tokens.
  - Validates optional `x-cron-timestamp` within a strict `5`-minute (`300,000 ms`) replay window (`401 REPLAY_EXPIRED` if stale/invalid).
  - `isSourceDueForFetch()` ensures inactive sources are skipped and active sources run only when `now - lastAttemptAt >= max(5, fetchIntervalMinutes)`.
  - `computeNextRetryDate()` enforces bounded exponential backoff (`60s * 2^(attempt-1)`, capped at `30 min`).
- **`src/app/api/internal/newsroom/tick/route.ts`:**
  - Exports `POST` only (returns `405` for `GET`).
  - Never reflects secrets or stack traces; wraps errors through `handleApiFailure()`.
- **`src/lib/newsroom/repository.ts` (`runDueScheduledWork` & `fetchSourceNow`):**
  - Recovers stale `running` fetch runs (`> 5 min`) and blocks concurrent overlapping fetches (`409 FETCH_IN_PROGRESS`).
  - Recovers stale locked AI jobs (`> 5 min`), selects up to 5 `pending` jobs whose `nextRetryAt <= now`, and prevents duplicates via unique `uq_ai_job_idempotency`.

---

## 2. Staging Environment & Live Tick Probes (`BLOCKED` Secret / `PASS` Fail-Closed)
- **Hostinger Env Check (`2026-12-04T03:08:53Z`):** `hosting_nodejs_list-environment-variables` (`u812583413`, `staging.anmolsandesh.org`) returned the 14 existing keys; **`NEWSROOM_CRON_SECRET` is not present** (existing secrets untouched).
- **Live HTTP Probes (`2026-12-04T03:09:06Z`):**
  - `POST https://staging.anmolsandesh.org/api/internal/newsroom/tick` (no header) → **`503`** (`code: "CRON_NOT_CONFIGURED"`)
  - `POST https://staging.anmolsandesh.org/api/internal/newsroom/tick` (`Authorization: Bearer invalid-token`) → **`503`** (`code: "CRON_NOT_CONFIGURED"`, zero secret exposure)
  - `GET https://staging.anmolsandesh.org/api/internal/newsroom/tick` → **`405`**

---

## 3. Hostinger Cron Status & Required Owner Actions (`BLOCKED`)
- `hosting_cron-jobs_list` (`u812583413`) at `2026-12-04T03:09:02Z` returned `[]`.
- Per safety rules, no cron job was created without `NEWSROOM_CRON_SECRET` configured on staging.

### Owner Configuration Instructions (Staging Only)
1. **Add Environment Variable in Hostinger hPanel:**
   - Navigate to **Websites → `staging.anmolsandesh.org` → Node.js → Environment Variables**.
   - Add `NEWSROOM_CRON_SECRET="<strong-32+-character-random-secret>"` without modifying or removing existing keys (`DATABASE_URL`, Google OAuth, etc.).
   - Save and **Restart** the staging Node.js application.
2. **Create Hostinger Cron Job (`*/15 * * * *`):**
   - Navigate to **Advanced → Cron Jobs → Create a New Cron Job** (`Custom` schedule `*/15 * * * *`) on account `u812583413`:
     ```sh
     curl -fsS -X POST "https://staging.anmolsandesh.org/api/internal/newsroom/tick" -H "Authorization: Bearer <NEWSROOM_CRON_SECRET>" -H "Content-Type: application/json" -d "{}"
     ```
   - *(Alternatively, after adding `NEWSROOM_CRON_SECRET` in hPanel and restarting Node.js, share approval to register the cron job via Hostinger API.)*
3. **Verify Live Execution:** Confirm cron output returns HTTP `200` (`{"ok":true,"data":{"executedAt":...,"sourcesAttempted":...,"aiJobsProcessed":...}}`) and check `rss_fetch_runs` / `/admin/ai-newsroom`.

---

## 4. Tests & Build Results (`PASS`)
Executed cleanly between `2026-12-04T03:09:07.4908331Z` and `2026-12-04T03:09:29.9833647Z`:
- `npm run lint`: **PASS** (`0` errors, `0` warnings)
- `npx tsc --noEmit`: **PASS** (`0` errors)
- `npm run test:newsroom`: **PASS** (`12/12` passed in `227.6ms` — includes `verifyCronRequest` valid/invalid/replay-expired, `isSourceDueForFetch`, and `computeNextRetryDate`)
- `npm run test:cms`: **PASS** (`8/8` passed in `1021.0ms`)
- `npm run build`: **PASS** (`90/90` routes compiled and built cleanly)

---

## 5. Safety Restrictions Confirmation
- Confirmed: Production (`https://anmolsandesh.org`), production database, DNS, database migrations, and GitHub `main` were **not** modified, and no uncontrolled RSS imports or duplicate article generations were triggered.
