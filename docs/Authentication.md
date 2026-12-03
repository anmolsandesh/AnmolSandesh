# Anmol Sandesh — Production Authentication Architecture

**Status:** Design Specification (Not yet active; current `/admin/login` and `AdminProvider` are Phase 4 demo UI stubs only.)

---

## 1. Strategy Evaluation: Custom DB-Session Auth vs Auth.js

| Criterion | Custom Server Session Auth (Recommended) | Auth.js (`next-auth`) |
|---|---|---|
| **Control over Editorial Lockout & Activation** | **Complete:** Native integration with `users.is_active`, `failed_login_attempts`, `locked_until`, and `activity_logs` inside the exact login transaction | Requires adapter callbacks + custom credentials overrides (`jwt` strategy default makes immediate revocation hard!) |
| **Instant Session Revocation** | **Immediate:** Suspending an editor or changing their role revokes their rows in `sessions` immediately on next request | Default stateless JWT sessions stay valid until `exp` unless DB session adapter overrides everything |
| **Next.js 16 `cacheComponents` & Node 22 Compatibility** | Simple `cookies()` lookup wrapped in a request-scoped `getServerSession()` helper inside Route Handlers & `<Suspense>` boundaries | Beta/v5 breaking churn around Next.js App Router updates |
| **Package Footprint on Hostinger** | Minimal — relies on Node 22 built-in `crypto` + Drizzle MySQL queries | Extra adapter/core dependency surface |

**Recommendation:** Implement **Database-Backed Opaque Session Cookies** using Node.js 22 standard cryptography (`crypto.randomBytes`, `crypto.scrypt` or `argon2` verified on Hostinger Linux x64, `crypto.createHash('sha256')`, `crypto.timingSafeEqual`).

---

## 2. Password Hashing & Credential Hygiene

- **Primary Algorithm:**
  - Preferred: **Argon2id** (`memoryCost: 19456` KiB / 19 MiB, `timeCost: 2`, `parallelism: 1`) if native binary verified cleanly on Hostinger Node.js 22 Linux x64; **or** Node.js 22 built-in **`crypto.scrypt`** (`N: 32768`, `r: 8`, `p: 1`, `keylen: 64`, 16-byte random salt per password) which requires zero native C++ addons and runs identically across Windows dev and Hostinger Linux.
- **Storage Format:** Standard PHC string (`$scrypt$ln=15,r=8,p=1$<salt_b64>$<hash_b64>` or `$argon2id$...`), allowing seamless future algorithm upgrades via `password_changed_at` & automatic rehash on login.
- **Password Policy (CMS Staff):** Minimum 12 characters, rejection of email/name substrings, checked against common weak password list before storing.
- **No Hardcoded Passwords:** Seed scripts must **never** commit plaintext or hardcoded admin passwords in Git. First-time setup uses a one-time bootstrap CLI (`scripts/bootstrap-admin.ts`) reading interactive TTY input or an ephemeral `BOOTSTRAP_TOKEN` env var that self-disables once a `super_admin` exists.

---

## 3. Cookie & Session Lifecycle

### 3.1 Token Generation & Storage
1. On verified login, generate `rawToken = crypto.randomBytes(32).toString('base64url')` (256 bits of CSPRNG entropy).
2. Store **only** `tokenHash = sha256(rawToken)` inside MySQL `sessions.token_hash` (never store raw cookie token in DB).
3. Send `rawToken` to the browser via `Set-Cookie` using `cookies().set(...)`.

### 3.2 Cookie Security Attributes
- **Cookie Name:**
  - Production HTTPS (`anmolsandesh.org`): `__Host-anmol_session` (the `__Host-` prefix enforces `Secure`, `Path=/`, and prevents subdomain injection!).
  - Local HTTP dev (`NODE_ENV !== 'production'`): `anmol_session` (since browsers reject `Secure` cookies over `http://localhost` in some edge configurations).
- **Flags:**
  - `HttpOnly: true` — unreadable by `document.cookie` / XSS scripts.
  - `Secure: process.env.NODE_ENV === 'production'` — HTTPS-only transmission.
  - `SameSite: 'lax'` — mitigates cross-site form/fetch CSRF while permitting normal top-level navigation.
  - `Path: '/'`
  - `MaxAge: 60 * 60 * 12` (12 hours active window; 7 days max absolute lifetime).

### 3.3 Sliding Expiration & Revocation
- **Idle Timeout:** `expires_at` initialized to `now + 12h`. If a valid request arrives with `< 6h` remaining, extend `expires_at` to `now + 12h` and update `last_seen_at` (capped by `created_at + 7d` absolute limit so compromised cookies cannot renew forever).
- **Immediate Revocation Triggers:**
  - User clicks `/api/auth/logout` -> `UPDATE sessions SET revoked_at = NOW() WHERE id = ?`.
  - User resets password -> revoke **all** active sessions for `user_id`.
  - Admin disables account (`is_active = 0`) or changes role -> revoke **all** active sessions for that `user_id`.
  - Password change while signed in -> keep current session, revoke all other sessions for `user_id`.

---

## 4. Failed Login Throttling, Lockout & Activation Checks

### 4.1 Login Verification Order (Server-Side)
1. Validate payload (`email` normalized `.trim().toLowerCase()`, `password` non-empty) and enforce per-IP rate limit (e.g., max 20 attempts / 15 min per client IP via `x-forwarded-for` behind Hostinger proxy).
2. Look up user by `email` (`deleted_at IS NULL`).
   - If user does not exist: perform a **dummy password hash verify** so response latency matches a real check (prevents timing user enumeration), then return generic `401 Unauthorized` (`अमान्य ईमेल या पासवर्ड`).
3. Check account lockout: if `locked_until IS NOT NULL && locked_until > NOW()`, log `auth.login.blocked` and return `423 Locked` (generic cooldown message without confirming account status excessively on unauthenticated responses if preferred, or structured `RETRY_AFTER` for legitimate locked staff).
4. Check account activation: if `is_active === 0`, log `auth.login.inactive` and return `403 Forbidden` (`खाता निष्क्रिय है। व्यवस्थापक से संपर्क करें।`).
5. Verify password hash via constant-time comparison:
   - **On failure:** Atomically increment `failed_login_attempts`. At threshold (`5` consecutive failures), set `locked_until = NOW() + 15 minutes`, write `activity_logs` (`auth.login.failed` / `auth.account.locked`), and return `401`.
   - **On success:** Reset `failed_login_attempts = 0`, `locked_until = NULL`, update `last_login_at = NOW()`, insert new `sessions` row, write `activity_logs` (`auth.login.success`), and return `200 OK`.

---

## 5. Password Reset Flow

1. **Request (`POST /api/auth/forgot-password`):**
   - Rate-limited by IP and email (max 3 requests/hour per email).
   - Always returns identical `200 OK` (`यदि ईमेल पंजीकृत है, तो पासवर्ड रीसेट लिंक भेजा गया है`) regardless of whether email exists (prevents enumeration).
   - If active user exists: generate 32-byte random reset token, store SHA-256 `token_hash` in `password_reset_tokens` with `expires_at = NOW() + 30 minutes`, invalidate any prior unused reset tokens for that user, and dispatch HTTPS reset link (`/admin/reset-password?token=...`) via configured transactional SMTP/API.
2. **Confirm (`POST /api/auth/reset-password`):**
   - Hash submitted `token` -> query `password_reset_tokens` inside a DB transaction (`used_at IS NULL AND expires_at > NOW()`).
   - Verify `users.is_active === 1` and new password meets strength policy.
   - Hash new password, update `users.password_hash` and `users.password_changed_at`, reset `failed_login_attempts = 0`, `locked_until = NULL`, mark `password_reset_tokens.used_at = NOW()`, **revoke all active `sessions` for `user_id`**, and record `auth.password.reset` in `activity_logs`.

---

## 6. CSRF Protection & Security Headers

Every mutating endpoint (`POST`, `PUT`, `PATCH`, `DELETE`) enforces defense-in-depth CSRF protection:
1. **`SameSite=Lax` cookie attribute** blocks cross-site `fetch`/`XHR`/form POST cookie transmission.
2. **Strict `Origin` / `Referer` Verification:** Middleware validates that `Origin` header matches `https://anmolsandesh.org` (or configured `APP_ORIGIN` in staging/local dev). Requests lacking matching `Origin` on mutating endpoints receive `403 CSRF_ORIGIN_MISMATCH`.
3. **Content-Type Enforcement:** JSON endpoints verify `Content-Type: application/json` (blocking simple cross-site HTML `<form>` submissions).
4. **Admin Route Hardening:**
   - All `/admin/*` pages retain `robots: noindex, nofollow`.
   - Sensitive `/api/auth/*` and `/api/admin/*` responses set `Cache-Control: no-store, private`.

---

## 7. Next.js 16 (`cacheComponents: true`) Integration Rules

- `next.config.ts` enables `cacheComponents: true`. Reading `cookies()` or database sessions turns any Server Component dynamic.
- Therefore:
  - Keep **public news/epaper pages** free of `cookies()` reads so public content stays maximally cacheable (`"use cache"` + `cacheTag('articles')`).
  - Perform **session validation in two layers**:
    1. **Edge/Proxy Route Guard (`src/proxy.ts` or `middleware.ts`):** Checks cookie presence on `/admin/*` (except `/admin/login` and `/admin/reset-password`) to redirect unauthenticated browsers quickly—never treating cookie presence alone as sufficient authorization!
    2. **Data Access Layer (`requireAuthSession(requiredPermissions)`):** Inside every API Route Handler, Server Action, and Server Component under `<Suspense>`, verifies `tokenHash` against MySQL `sessions` + `users` + `roles` + `role_permissions`.


---

## 8. Phase 6B Implementation & Local Setup Guide

### 8.1 Implemented Server Auth Modules (`src/lib/auth/`)
- [constants.ts](file:///d:/AnmolSandesh-main/src/lib/auth/constants.ts) — Cookie `__Host-anmol_session`, `12h` idle TTL, `7d` absolute max lifetime, `6h` sliding renewal window, `5`-attempt / `15m` lockout, and `scrypt` parameters (`N=32768`, `r=8`, `p=1`, `keylen=64`, `maxmem=64 MiB`).
- [password.ts](file:///d:/AnmolSandesh-main/src/lib/auth/password.ts) — Node.js `crypto.scrypt` PHC hashing (`$scrypt$ln=15,r=8,p=1$...`), `crypto.timingSafeEqual` verification, and dummy hash verification for timing-attack resistance.
- [tokens.ts](file:///d:/AnmolSandesh-main/src/lib/auth/tokens.ts) — CSPRNG 32-byte URL-safe token generation (`generateSessionToken`) and SHA-256 hex hashing (`hashSessionToken`).
- [csrf.ts](file:///d:/AnmolSandesh-main/src/lib/auth/csrf.ts) & [rate-limit.ts](file:///d:/AnmolSandesh-main/src/lib/auth/rate-limit.ts) — Origin/Referer CSRF check, JSON content-type guard, and sliding-window IP throttling (`20` req / `15m`).
- [repository.ts](file:///d:/AnmolSandesh-main/src/lib/auth/repository.ts) — `AuthRepository` contract + `createDrizzleAuthRepository(db)` + isolated unit-test-only `createInMemoryTestAuthRepository()` (zero hardcoded default accounts). Fails closed (`AuthConfigurationError`) when `DATA_SOURCE_MODE !== "mysql"` or `DATABASE_URL` is absent.
- [service.ts](file:///d:/AnmolSandesh-main/src/lib/auth/service.ts), [handlers.ts](file:///d:/AnmolSandesh-main/src/lib/auth/handlers.ts), [session.ts](file:///d:/AnmolSandesh-main/src/lib/auth/session.ts) — Core login/session/logout logic, Next.js 16 async `await cookies()` helpers, and Route Handler adapters (`/api/auth/login`, `/api/auth/logout`, `/api/auth/session`).
- [route-guard.ts](file:///d:/AnmolSandesh-main/src/lib/auth/route-guard.ts) & [src/proxy.ts](file:///d:/AnmolSandesh-main/src/proxy.ts) — Edge cookie pre-check protecting `/admin` & `/admin/*` (excluding `/admin/login`) while keeping all public routes untouched.

### 8.2 Cookie & Local HTTP Behavior
- All environments use cookie name **`__Host-anmol_session`** (`HttpOnly`, `SameSite=Lax`, `Path=/`).
- `Secure` flag is `true` automatically when `NODE_ENV === "production"` (HTTPS `https://anmolsandesh.org`) and `false` in local HTTP dev (`localhost`) so local API/browser testing works without weakening production transport security.

### 8.3 Environment Variables, Testing & Remaining Setup Steps
1. **Required Env Vars (`.env.local` for local dev):**
   - `DATABASE_URL="mysql://<user>:<password>@127.0.0.1:3306/anmol_sandesh_dev"`
   - `DATA_SOURCE_MODE="mysql"` (required for `/api/auth/login` and session verification; fails closed with HTTP `503` otherwise)
   - `APP_ORIGIN="http://localhost:3000"` (`https://anmolsandesh.org` in production)
2. **Automated Verification Command:**
   ```bash
   npm run test:auth
   ```
   Executes isolated unit tests in `tests/auth/` (using `createInMemoryTestAuthRepository`, not live MySQL).
3. **Database Prerequisites Before Live Login Works:**
   - Start MySQL 8 / MariaDB locally (or configure Hostinger MySQL in production rollout), run `npm run db:migrate` and `npm run db:seed`, then create an initial admin record securely via future one-time bootstrap CLI (no hardcoded admin passwords exist in the repository).


### 8.4 Secure Initial Super Admin Bootstrap (`npm run db:bootstrap-admin`)
Implemented in [src/db/bootstrap-admin.ts](file:///d:/AnmolSandesh-main/src/db/bootstrap-admin.ts) & [src/db/bootstrap-helpers.ts](file:///d:/AnmolSandesh-main/src/db/bootstrap-helpers.ts):
- Requires explicit authorization (`BOOTSTRAP_CONFIRM="CREATE_INITIAL_SUPER_ADMIN"`) plus valid `DATABASE_URL` and completed migrations + Tier A role seed (`npm run db:migrate && npm run db:seed`).
- Supports **passwordless Google-only bootstrap** (`BOOTSTRAP_AUTH_MODE="google"`, storing unusable sentinel `"!OAUTH_NO_PASSWORD!"`, validating exact `ADMIN_ALLOWED_EMAIL`) as well as strong password mode (`>= 12` chars `scrypt`).
- **Single-Bootstrap Safety:** Refuses execution (`exit 1`) if any active non-deleted `super_admin` already exists in `users`, preventing privilege overwrite.

---

## 9. Phase 6E Google OAuth 2.0 Admin Authentication

Implemented in [src/lib/auth/google.ts](file:///d:/AnmolSandesh-main/src/lib/auth/google.ts), [src/lib/auth/service.ts](file:///d:/AnmolSandesh-main/src/lib/auth/service.ts), [src/lib/auth/handlers.ts](file:///d:/AnmolSandesh-main/src/lib/auth/handlers.ts), [src/app/api/auth/google/route.ts](file:///d:/AnmolSandesh-main/src/app/api/auth/google/route.ts), and [src/app/api/auth/google/callback/route.ts](file:///d:/AnmolSandesh-main/src/app/api/auth/google/callback/route.ts):

- **Protocol:** Authorization Code flow with PKCE (`S256`), CSPRNG `state`, and `nonce` stored inside an HMAC-SHA256 signed `HttpOnly`, `SameSite=Lax`, `Secure` (production) transaction cookie (`__Host-anmol_oauth_tx`, 10-minute TTL).
- **ID Token Cryptographic Verification:** Uses `jose` (`createRemoteJWKSet` against `https://www.googleapis.com/oauth2/v3/certs` + `jwtVerify`) to verify RS256/ES256 signature, issuer (`https://accounts.google.com` / `accounts.google.com`), audience (`GOOGLE_CLIENT_ID`), expiration, `nonce`, and `email_verified === true`. Access/refresh tokens are discarded immediately and never persisted.
- **Strict Authorization & Account Linking:**
  - Exact case-insensitive match against `ADMIN_ALLOWED_EMAIL` (e.g. `digital.anmolsandesh@gmail.com`). Any other Gmail account is rejected (`403`) and logged as `auth.google.unauthorized`.
  - Requires a pre-existing, active, bootstrapped row in MySQL `users`; public Google sign-up **never** creates admin accounts.
  - Pins Google's immutable `sub` (`users.google_sub`) on first verified login; any future `sub` mismatch is blocked (`auth.google.subject_mismatch`).
- **Session Preservation:** Successful Google verification mints the exact same 256-bit opaque SHA-256 DB session (`__Host-anmol_session`), preserving server-side RBAC, CSRF origin protection, sliding expiry, instant revocation, and `/admin/login` audit trail.
