import test from "node:test";
import assert from "node:assert/strict";
import { ROLE_PERMISSIONS } from "../../src/lib/admin/permissions";
import { LOGIN_MAX_FAILED_ATTEMPTS, SESSION_ABSOLUTE_MAX_MS, SESSION_IDLE_TTL_MS } from "../../src/lib/auth/constants";
import { hashPassword } from "../../src/lib/auth/password";
import { createInMemoryTestAuthRepository, type AuthUserRecord } from "../../src/lib/auth/repository";
import {
  authenticateWithPassword,
  logoutByToken,
  validateSessionToken,
} from "../../src/lib/auth/service";
import { hashSessionToken } from "../../src/lib/auth/tokens";

async function createSampleTestUser(
  overrides: Partial<AuthUserRecord> = {},
): Promise<AuthUserRecord> {
  const passwordHash = await hashPassword("TestDeskSecret#2026");
  return {
    id: "user-test-editor-1",
    name: "Test Desk Editor",
    email: "test-editor@example.invalid",
    passwordHash,
    designation: "Senior Desk Editor",
    role: "editor",
    permissions: [...ROLE_PERMISSIONS.editor],
    isActive: true,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    deletedAt: null,
    ...overrides,
  };
}

test("successful login stores hashed session token only and validates session", async () => {
  const user = await createSampleTestUser();
  const repo = createInMemoryTestAuthRepository([user]);
  const now = new Date("2026-12-03T10:00:00.000Z");

  const login = await authenticateWithPassword(repo, {
    email: "TEST-EDITOR@example.invalid",
    password: "TestDeskSecret#2026",
    ipAddress: "127.0.0.1",
    userAgent: "node-test",
    now,
  });

  assert.equal(login.ok, true);
  if (!login.ok) return;

  assert.equal(login.user.email, "test-editor@example.invalid");
  assert.equal("passwordHash" in login.user, false);

  const sessions = repo.getSessionsSnapshot();
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].tokenHash, hashSessionToken(login.rawSessionToken));
  assert.notEqual(sessions[0].tokenHash, login.rawSessionToken);

  const check = await validateSessionToken(repo, login.rawSessionToken, now);
  assert.equal(check.valid, true);
  if (check.valid) {
    assert.equal(check.user.id, user.id);
    assert.equal(check.user.role, "editor");
  }
});

test("wrong password fails with generic message and locks account after threshold", async () => {
  const user = await createSampleTestUser();
  const repo = createInMemoryTestAuthRepository([user]);
  const start = new Date("2026-12-03T10:00:00.000Z");

  for (let i = 1; i < LOGIN_MAX_FAILED_ATTEMPTS; i++) {
    const res = await authenticateWithPassword(repo, {
      email: user.email,
      password: "WrongPassword123",
      ipAddress: "127.0.0.1",
      userAgent: "node-test",
      now: start,
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.httpStatus, 401);
      assert.equal(res.code, "INVALID_CREDENTIALS");
    }
  }

  // 5th failure triggers lockout
  const fifth = await authenticateWithPassword(repo, {
    email: user.email,
    password: "WrongPassword123",
    ipAddress: "127.0.0.1",
    userAgent: "node-test",
    now: start,
  });
  assert.equal(fifth.ok, false);

  // Even the right password is blocked while lockedUntil > now
  const lockedAttempt = await authenticateWithPassword(repo, {
    email: user.email,
    password: "TestDeskSecret#2026",
    ipAddress: "127.0.0.1",
    userAgent: "node-test",
    now: new Date(start.getTime() + 60_000),
  });
  assert.equal(lockedAttempt.ok, false);
  if (!lockedAttempt.ok) {
    assert.equal(lockedAttempt.httpStatus, 423);
    assert.equal(lockedAttempt.code, "ACCOUNT_LOCKED");
  }
});

test("inactive user login is rejected generically and existing session is invalidated", async () => {
  const user = await createSampleTestUser({ isActive: false });
  const repo = createInMemoryTestAuthRepository([user]);

  const login = await authenticateWithPassword(repo, {
    email: user.email,
    password: "TestDeskSecret#2026",
    ipAddress: null,
    userAgent: null,
  });

  assert.equal(login.ok, false);
  if (!login.ok) {
    assert.equal(login.httpStatus, 401);
    assert.match(login.message, /अमान्य ईमेल या पासवर्ड/);
  }

  // Simulate session issued earlier before account deactivation
  const activeUser = await createSampleTestUser({ id: "usr-deactivated-later", email: "deact@example.invalid", isActive: true });
  const repo2 = createInMemoryTestAuthRepository([activeUser]);
  const okLogin = await authenticateWithPassword(repo2, {
    email: activeUser.email,
    password: "TestDeskSecret#2026",
    ipAddress: null,
    userAgent: null,
  });
  assert.equal(okLogin.ok, true);
  if (!okLogin.ok) return;

  // Admin disables user directly
  const loaded = await repo2.findUserById(activeUser.id);
  assert.ok(loaded);
  // Test revocation behavior using a repo snapshot with inactive user:
  const inactiveRepo = createInMemoryTestAuthRepository([
    { ...loaded, isActive: false },
  ]);
  await inactiveRepo.createSession({
    userId: loaded.id,
    tokenHash: hashSessionToken(okLogin.rawSessionToken),
    ipAddress: null,
    userAgent: null,
    expiresAt: new Date(Date.now() + SESSION_IDLE_TTL_MS),
  });

  const sessionRes = await validateSessionToken(inactiveRepo, okLogin.rawSessionToken);
  assert.equal(sessionRes.valid, false);
  if (!sessionRes.valid) {
    assert.equal(sessionRes.reason, "ACCOUNT_INACTIVE");
  }
});

test("expired, absolute-capped, revoked, and logged-out sessions are rejected", async () => {
  const user = await createSampleTestUser();
  const repo = createInMemoryTestAuthRepository([user]);
  const t0 = new Date("2026-12-03T10:00:00.000Z");

  const login = await authenticateWithPassword(repo, {
    email: user.email,
    password: "TestDeskSecret#2026",
    ipAddress: "127.0.0.1",
    userAgent: "node-test",
    now: t0,
  });
  assert.equal(login.ok, true);
  if (!login.ok) return;

  // Expired after idle TTL (12h + 1ms)
  const afterIdle = new Date(t0.getTime() + SESSION_IDLE_TTL_MS + 1000);
  const expiredCheck = await validateSessionToken(repo, login.rawSessionToken, afterIdle);
  assert.equal(expiredCheck.valid, false);
  if (!expiredCheck.valid) assert.equal(expiredCheck.reason, "EXPIRED");

  // Sliding renewal extends valid session near expiry (<6h remaining)
  const nearExpiry = new Date(t0.getTime() + SESSION_IDLE_TTL_MS - 60_000);
  const renewed = await validateSessionToken(repo, login.rawSessionToken, nearExpiry);
  assert.equal(renewed.valid, true);
  if (renewed.valid) {
    assert.ok(renewed.expiresAt.getTime() > nearExpiry.getTime() + 60_000);
  }

  // Exceeding 7-day absolute cap rejects and revokes even if renewed
  const pastAbsolute = new Date(t0.getTime() + SESSION_ABSOLUTE_MAX_MS + 1000);
  const capped = await validateSessionToken(repo, login.rawSessionToken, pastAbsolute);
  assert.equal(capped.valid, false);

  // Explicit logout revokes active session immediately
  const login2 = await authenticateWithPassword(repo, {
    email: user.email,
    password: "TestDeskSecret#2026",
    ipAddress: "127.0.0.1",
    userAgent: "node-test",
    now: t0,
  });
  assert.equal(login2.ok, true);
  if (!login2.ok) return;

  const loggedOut = await logoutByToken(
    repo,
    login2.rawSessionToken,
    { ipAddress: "127.0.0.1", userAgent: "node-test" },
    t0,
  );
  assert.equal(loggedOut, true);

  const afterLogout = await validateSessionToken(repo, login2.rawSessionToken, t0);
  assert.equal(afterLogout.valid, false);
  if (!afterLogout.valid) {
    assert.equal(afterLogout.reason, "REVOKED");
  }
});
