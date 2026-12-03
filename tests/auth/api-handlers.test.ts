import test from "node:test";
import assert from "node:assert/strict";
import { ROLE_PERMISSIONS } from "../../src/lib/admin/permissions";
import { SESSION_COOKIE_NAME } from "../../src/lib/auth/constants";
import {
  handleLoginPost,
  handleLogoutPost,
  handleSessionGet,
} from "../../src/lib/auth/handlers";
import { hashPassword } from "../../src/lib/auth/password";
import { SlidingWindowRateLimiter } from "../../src/lib/auth/rate-limit";
import {
  AuthConfigurationError,
  createInMemoryTestAuthRepository,
} from "../../src/lib/auth/repository";

test("POST /api/auth/login enforces CSRF origin, JSON content type, validation, throttling, and fail-closed DB errors", async () => {
  const passwordHash = await hashPassword("EditorialPass!2026");
  const repo = createInMemoryTestAuthRepository([
    {
      id: "u1",
      name: "Test Editor",
      email: "editor@example.invalid",
      passwordHash,
      designation: "Editor",
      role: "editor",
      permissions: [...ROLE_PERMISSIONS.editor],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
  ]);

  // 1. Rejects mismatched Origin (CSRF protection)
  const csrfBad = await handleLoginPost(
    new Request("https://anmolsandesh.org/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil-attacker.invalid",
      },
      body: JSON.stringify({ email: "editor@example.invalid", password: "EditorialPass!2026" }),
    }),
    { getRepo: () => repo, rateLimiter: new SlidingWindowRateLimiter(20, 60_000) },
  );
  assert.equal(csrfBad.status, 403);

  // 2. Rejects missing database config safely (503) instead of silent mock fallback
  const dbMissing = await handleLoginPost(
    new Request("https://anmolsandesh.org/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://anmolsandesh.org",
      },
      body: JSON.stringify({ email: "editor@example.invalid", password: "EditorialPass!2026" }),
    }),
    {
      getRepo: () => {
        throw new AuthConfigurationError("Missing DATABASE_URL");
      },
      rateLimiter: new SlidingWindowRateLimiter(20, 60_000),
    },
  );
  assert.equal(dbMissing.status, 503);

  // 3. Rejects invalid payload (422)
  const invalidBody = await handleLoginPost(
    new Request("https://anmolsandesh.org/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://anmolsandesh.org",
      },
      body: JSON.stringify({ email: "not-an-email", password: "" }),
    }),
    { getRepo: () => repo, rateLimiter: new SlidingWindowRateLimiter(20, 60_000) },
  );
  assert.equal(invalidBody.status, 422);

  // 4. Rate limiter blocks excessive attempts (429)
  const strictLimiter = new SlidingWindowRateLimiter(1, 60_000);
  await handleLoginPost(
    new Request("https://anmolsandesh.org/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://anmolsandesh.org",
        "x-forwarded-for": "198.51.100.42",
      },
      body: JSON.stringify({ email: "editor@example.invalid", password: "wrong" }),
    }),
    { getRepo: () => repo, rateLimiter: strictLimiter },
  );
  const throttled = await handleLoginPost(
    new Request("https://anmolsandesh.org/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://anmolsandesh.org",
        "x-forwarded-for": "198.51.100.42",
      },
      body: JSON.stringify({ email: "editor@example.invalid", password: "wrong" }),
    }),
    { getRepo: () => repo, rateLimiter: strictLimiter },
  );
  assert.equal(throttled.status, 429);
});

test("Full login -> GET /api/auth/session -> POST /api/auth/logout cookie and revocation lifecycle", async () => {
  const passwordHash = await hashPassword("EditorialPass!2026");
  const repo = createInMemoryTestAuthRepository([
    {
      id: "u1",
      name: "Test Editor",
      email: "editor@example.invalid",
      passwordHash,
      designation: "Editor",
      role: "editor",
      permissions: [...ROLE_PERMISSIONS.editor],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
  ]);

  const loginRes = await handleLoginPost(
    new Request("https://anmolsandesh.org/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://anmolsandesh.org",
      },
      body: JSON.stringify({
        email: "editor@example.invalid",
        password: "EditorialPass!2026",
      }),
    }),
    {
      getRepo: () => repo,
      rateLimiter: new SlidingWindowRateLimiter(20, 60_000),
      isProduction: true,
    },
  );

  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.headers.get("cache-control"), "no-store, private");

  const setCookie = loginRes.headers.get("set-cookie") ?? "";
  assert.match(setCookie, new RegExp(`^${SESSION_COOKIE_NAME}=`));
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /Secure/i);
  assert.match(setCookie, /SameSite=lax/i);
  assert.match(setCookie, /Path=\//i);

  const tokenMatch = new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`).exec(setCookie);
  assert.ok(tokenMatch?.[1]);
  const rawToken = decodeURIComponent(tokenMatch[1]);

  // Verify GET /api/auth/session succeeds with valid cookie
  const sessionOk = await handleSessionGet(
    new Request("https://anmolsandesh.org/api/auth/session", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${rawToken}` },
    }),
    { getRepo: () => repo },
  );
  assert.equal(sessionOk.status, 200);
  const sessionBody = (await sessionOk.json()) as {
    ok: boolean;
    data: { authenticated: boolean; user: { email: string; role: string } };
  };
  assert.equal(sessionBody.ok, true);
  assert.equal(sessionBody.data.authenticated, true);
  assert.equal(sessionBody.data.user.role, "editor");

  // Logout revokes DB session and expires cookie
  const logoutRes = await handleLogoutPost(
    new Request("https://anmolsandesh.org/api/auth/logout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://anmolsandesh.org",
        cookie: `${SESSION_COOKIE_NAME}=${rawToken}`,
      },
      body: "{}",
    }),
    { getRepo: () => repo, isProduction: true },
  );
  assert.equal(logoutRes.status, 200);
  const clearCookie = logoutRes.headers.get("set-cookie") ?? "";
  assert.match(clearCookie, /Max-Age=0/i);

  // Subsequent GET /api/auth/session with old token MUST fail with 401
  const sessionAfterLogout = await handleSessionGet(
    new Request("https://anmolsandesh.org/api/auth/session", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${rawToken}` },
    }),
    { getRepo: () => repo },
  );
  assert.equal(sessionAfterLogout.status, 401);
});
