import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { ROLE_PERMISSIONS } from "../../src/lib/admin/permissions";
import {
  OAUTH_TX_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from "../../src/lib/auth/constants";
import {
  buildGoogleAuthorizationUrl,
  createOAuthTransaction,
  getGoogleOAuthConfig,
  GoogleOAuthConfigError,
  GoogleOAuthTokenError,
  verifyGoogleIdToken,
  verifyOAuthTransactionCookie,
  type GoogleOAuthConfig,
} from "../../src/lib/auth/google";
import {
  handleGoogleAuthCallback,
  handleGoogleAuthStart,
  handleLoginPost,
} from "../../src/lib/auth/handlers";
import { SlidingWindowRateLimiter } from "../../src/lib/auth/rate-limit";
import { createInMemoryTestAuthRepository } from "../../src/lib/auth/repository";
import { authenticateWithGoogleIdentity } from "../../src/lib/auth/service";

const TEST_OAUTH_CONFIG: GoogleOAuthConfig = {
  clientId: "test-client-id.apps.googleusercontent.com",
  clientSecret: "test-client-secret-material",
  redirectUri: "https://staging.anmolsandesh.org/api/auth/google/callback",
  allowedAdminEmail: "digital.anmolsandesh@gmail.com",
  stateSigningKey: crypto
    .createHash("sha256")
    .update("test-oauth-signing-key")
    .digest(),
};

test("Google OAuth PKCE, state, nonce, and RS256 ID token cryptographic verification", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  jwk.kid = "test-google-key-1";
  jwk.alg = "RS256";
  jwk.use = "sig";
  const localJwks = createLocalJWKSet({ keys: [jwk] });

  const { tx, signedCookieValue } = createOAuthTransaction(
    TEST_OAUTH_CONFIG,
    "/admin/news",
  );

  // Build Google Authorization URL with PKCE S256 & select_account
  const authUrl = new URL(buildGoogleAuthorizationUrl(TEST_OAUTH_CONFIG, tx));
  assert.equal(authUrl.origin, "https://accounts.google.com");
  assert.equal(authUrl.searchParams.get("client_id"), TEST_OAUTH_CONFIG.clientId);
  assert.equal(authUrl.searchParams.get("redirect_uri"), TEST_OAUTH_CONFIG.redirectUri);
  assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
  assert.equal(authUrl.searchParams.get("state"), tx.state);
  assert.equal(authUrl.searchParams.get("nonce"), tx.nonce);
  assert.equal(authUrl.searchParams.get("prompt"), "select_account");

  const expectedChallenge = crypto
    .createHash("sha256")
    .update(tx.codeVerifier, "utf8")
    .digest("base64url");
  assert.equal(authUrl.searchParams.get("code_challenge"), expectedChallenge);

  // Verify transaction cookie verification & state tampering resistance
  const verifiedTx = verifyOAuthTransactionCookie(
    TEST_OAUTH_CONFIG,
    signedCookieValue,
    tx.state,
  );
  assert.ok(verifiedTx);
  assert.equal(verifiedTx.nextPath, "/admin/news");
  assert.equal(
    verifyOAuthTransactionCookie(TEST_OAUTH_CONFIG, signedCookieValue, "wrong-state"),
    null,
  );
  assert.equal(
    verifyOAuthTransactionCookie(
      TEST_OAUTH_CONFIG,
      `${signedCookieValue}tamper`,
      tx.state,
    ),
    null,
  );

  // Valid signed RS256 ID token passes signature, iss, aud, exp, nonce, email_verified
  const validJwt = await new SignJWT({
    email: "Digital.AnmolSandesh@gmail.com",
    email_verified: true,
    nonce: tx.nonce,
    name: "Anmol Sandesh Admin",
  })
    .setProtectedHeader({ alg: "RS256", kid: "test-google-key-1" })
    .setIssuer("https://accounts.google.com")
    .setAudience(TEST_OAUTH_CONFIG.clientId)
    .setSubject("google-sub-12345")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);

  const verifiedClaims = await verifyGoogleIdToken(
    validJwt,
    TEST_OAUTH_CONFIG,
    tx.nonce,
    localJwks,
  );
  assert.equal(verifiedClaims.sub, "google-sub-12345");
  assert.equal(verifiedClaims.email, "digital.anmolsandesh@gmail.com");
  assert.equal(verifiedClaims.emailVerified, true);

  // Wrong audience, wrong issuer, wrong nonce, expired token all fail
  const wrongAudienceJwt = await new SignJWT({
    email: "digital.anmolsandesh@gmail.com",
    email_verified: true,
    nonce: tx.nonce,
  })
    .setProtectedHeader({ alg: "RS256", kid: "test-google-key-1" })
    .setIssuer("https://accounts.google.com")
    .setAudience("another-client-id")
    .setSubject("google-sub-12345")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);

  await assert.rejects(
    () =>
      verifyGoogleIdToken(wrongAudienceJwt, TEST_OAUTH_CONFIG, tx.nonce, localJwks),
    GoogleOAuthTokenError,
  );

  const wrongNonceJwt = await new SignJWT({
    email: "digital.anmolsandesh@gmail.com",
    email_verified: true,
    nonce: "mismatched-nonce",
  })
    .setProtectedHeader({ alg: "RS256", kid: "test-google-key-1" })
    .setIssuer("https://accounts.google.com")
    .setAudience(TEST_OAUTH_CONFIG.clientId)
    .setSubject("google-sub-12345")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);

  await assert.rejects(
    () => verifyGoogleIdToken(wrongNonceJwt, TEST_OAUTH_CONFIG, tx.nonce, localJwks),
    GoogleOAuthTokenError,
  );

  const expiredJwt = await new SignJWT({
    email: "digital.anmolsandesh@gmail.com",
    email_verified: true,
    nonce: tx.nonce,
  })
    .setProtectedHeader({ alg: "RS256", kid: "test-google-key-1" })
    .setIssuer("https://accounts.google.com")
    .setAudience(TEST_OAUTH_CONFIG.clientId)
    .setSubject("google-sub-12345")
    .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
    .setExpirationTime(Math.floor(Date.now() / 1000) - 600)
    .sign(privateKey);

  await assert.rejects(
    () => verifyGoogleIdToken(expiredJwt, TEST_OAUTH_CONFIG, tx.nonce, localJwks),
    GoogleOAuthTokenError,
  );
});

test("Google OAuth enforces exact allowlisting, email_verified, pre-bootstrapped DB user, subject binding, and passwordless sentinel", async () => {
  const repo = createInMemoryTestAuthRepository([
    {
      id: "sa-1",
      name: "Anmol Sandesh Super Admin",
      email: "digital.anmolsandesh@gmail.com",
      passwordHash: "!OAUTH_NO_PASSWORD!",
      designation: "प्रमुख व्यवस्थापक (Super Admin)",
      role: "super_admin",
      permissions: [...ROLE_PERMISSIONS.super_admin],
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastLoginAt: null,
      deletedAt: null,
    },
  ]);

  // 1. Google-only sentinel account MUST reject password login
  const pwdAttempt = await handleLoginPost(
    new Request("https://staging.anmolsandesh.org/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://staging.anmolsandesh.org",
      },
      body: JSON.stringify({
        email: "digital.anmolsandesh@gmail.com",
        password: "!OAUTH_NO_PASSWORD!",
      }),
    }),
    { getRepo: () => repo, rateLimiter: new SlidingWindowRateLimiter(20, 60_000) },
  );
  assert.equal(pwdAttempt.status, 401);

  // 2. Arbitrary Gmail account rejected even if email_verified=true
  const otherGmail = await authenticateWithGoogleIdentity(repo, {
    sub: "other-sub-999",
    email: "random.user@gmail.com",
    emailVerified: true,
    allowedAdminEmail: "digital.anmolsandesh@gmail.com",
    ipAddress: "203.0.113.10",
    userAgent: "TestBrowser/1.0",
  });
  assert.equal(otherGmail.ok, false);
  if (!otherGmail.ok) {
    assert.equal(otherGmail.code, "UNAUTHORIZED_GOOGLE_ACCOUNT");
    assert.equal(otherGmail.httpStatus, 403);
  }

  // 3. Unverified email rejected even if email matches allowlist
  const unverified = await authenticateWithGoogleIdentity(repo, {
    sub: "sub-001",
    email: "digital.anmolsandesh@gmail.com",
    emailVerified: false,
    allowedAdminEmail: "digital.anmolsandesh@gmail.com",
    ipAddress: "203.0.113.10",
    userAgent: "TestBrowser/1.0",
  });
  assert.equal(unverified.ok, false);
  if (!unverified.ok) {
    assert.equal(unverified.code, "EMAIL_NOT_VERIFIED");
  }

  // 4. Authorized verified email logs in, links googleSub, mints opaque session & writes audit log
  const authorized = await authenticateWithGoogleIdentity(repo, {
    sub: "google-sub-official-001",
    email: "digital.anmolsandesh@gmail.com",
    emailVerified: true,
    allowedAdminEmail: "digital.anmolsandesh@gmail.com",
    ipAddress: "203.0.113.10",
    userAgent: "TestBrowser/1.0",
  });
  assert.equal(authorized.ok, true);
  if (authorized.ok) {
    assert.equal(authorized.user.role, "super_admin");
    assert.equal(authorized.user.email, "digital.anmolsandesh@gmail.com");
  }

  // 5. Subsequent login with DIFFERENT Google `sub` for same email MUST fail (subject pinning)
  const hijackedSub = await authenticateWithGoogleIdentity(repo, {
    sub: "google-sub-hijack-999",
    email: "digital.anmolsandesh@gmail.com",
    emailVerified: true,
    allowedAdminEmail: "digital.anmolsandesh@gmail.com",
    ipAddress: "203.0.113.11",
    userAgent: "TestBrowser/1.0",
  });
  assert.equal(hijackedSub.ok, false);
  if (!hijackedSub.ok) {
    assert.equal(hijackedSub.code, "GOOGLE_SUBJECT_MISMATCH");
  }

  // 6. Empty DB (allowlisted email not bootstrapped) must NEVER auto-create admin
  const emptyRepo = createInMemoryTestAuthRepository([]);
  const notBootstrapped = await authenticateWithGoogleIdentity(emptyRepo, {
    sub: "google-sub-official-001",
    email: "digital.anmolsandesh@gmail.com",
    emailVerified: true,
    allowedAdminEmail: "digital.anmolsandesh@gmail.com",
    ipAddress: "203.0.113.10",
    userAgent: "TestBrowser/1.0",
  });
  assert.equal(notBootstrapped.ok, false);
  if (!notBootstrapped.ok) {
    assert.equal(notBootstrapped.code, "ACCOUNT_NOT_BOOTSTRAPPED");
  }

  const auditActions = repo.getAuditLogsSnapshot().map((l) => l.action);
  assert.ok(auditActions.includes("auth.google.unauthorized"));
  assert.ok(auditActions.includes("auth.google.email_unverified"));
  assert.ok(auditActions.includes("auth.google.identity_linked"));
  assert.ok(auditActions.includes("auth.google.login_success"));
  assert.ok(auditActions.includes("auth.google.subject_mismatch"));
});

test("Google OAuth start & callback HTTP handlers manage signed cookies, session issuance, and reverse-proxy APP_ORIGIN", async () => {
  const mutableEnv = process.env as Record<string, string | undefined>;
  const prevOrigin = mutableEnv.APP_ORIGIN;
  mutableEnv.APP_ORIGIN = "https://staging.anmolsandesh.org";

  try {
    const repo = createInMemoryTestAuthRepository([
      {
        id: "sa-1",
        name: "Anmol Sandesh Super Admin",
        email: "digital.anmolsandesh@gmail.com",
        passwordHash: "!OAUTH_NO_PASSWORD!",
        designation: "Super Admin",
        role: "super_admin",
        permissions: [...ROLE_PERMISSIONS.super_admin],
        isActive: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        deletedAt: null,
      },
    ]);

    const limiter = new SlidingWindowRateLimiter(20, 60_000);
    const startRes = await handleGoogleAuthStart(
      new Request("http://127.0.0.1:3000/api/auth/google?next=/admin/epaper", {
        method: "GET",
      }),
      {
        getRepo: () => repo,
        getGoogleConfig: () => TEST_OAUTH_CONFIG,
        rateLimiter: limiter,
        isProduction: true,
      },
    );

    assert.equal(startRes.status, 302);
    const redirectLocation = startRes.headers.get("location") ?? "";
    const authRedirectUrl = new URL(redirectLocation);
    assert.equal(authRedirectUrl.origin, "https://accounts.google.com");

    const txCookie = startRes.cookies.get(OAUTH_TX_COOKIE_NAME);
    assert.ok(txCookie?.value);
    assert.equal(txCookie.httpOnly, true);
    assert.equal(txCookie.secure, true);

    const stateParam = authRedirectUrl.searchParams.get("state")!;
    const nonceParam = authRedirectUrl.searchParams.get("nonce")!;

    // Authorized callback succeeds and redirects to APP_ORIGIN + nextPath
    const callbackOk = await handleGoogleAuthCallback(
      new Request(
        `http://127.0.0.1:3000/api/auth/google/callback?code=auth-code-1&state=${encodeURIComponent(stateParam)}`,
      ),
      {
        getRepo: () => repo,
        getGoogleConfig: () => TEST_OAUTH_CONFIG,
        explicitTxCookie: txCookie.value,
        rateLimiter: limiter,
        isProduction: true,
        exchangeCode: async () => "mock-id-token-jwt",
        verifyIdToken: async (_token, _cfg, expectedNonce) => {
          assert.equal(expectedNonce, nonceParam);
          return {
            sub: "google-sub-official-001",
            email: "digital.anmolsandesh@gmail.com",
            emailVerified: true,
          };
        },
      },
    );

    assert.equal(callbackOk.status, 302);
    assert.equal(
      callbackOk.headers.get("location"),
      "https://staging.anmolsandesh.org/admin/epaper",
    );
    const sessionCookie = callbackOk.cookies.get(SESSION_COOKIE_NAME);
    assert.ok(sessionCookie?.value);
    assert.equal(sessionCookie.httpOnly, true);
    assert.equal(sessionCookie.secure, true);

    // Unauthorized email callback fails cleanly to /admin/login?error=unauthorized_google_account without minting session cookie
    const callbackUnauthorized = await handleGoogleAuthCallback(
      new Request(
        `http://127.0.0.1:3000/api/auth/google/callback?code=auth-code-2&state=${encodeURIComponent(stateParam)}`,
      ),
      {
        getRepo: () => repo,
        getGoogleConfig: () => TEST_OAUTH_CONFIG,
        explicitTxCookie: txCookie.value,
        rateLimiter: limiter,
        isProduction: true,
        exchangeCode: async () => "mock-id-token-jwt-2",
        verifyIdToken: async () => ({
          sub: "unauth-sub",
          email: "intruder@gmail.com",
          emailVerified: true,
        }),
      },
    );

    assert.equal(callbackUnauthorized.status, 302);
    assert.equal(
      callbackUnauthorized.headers.get("location"),
      "https://staging.anmolsandesh.org/admin/login?error=unauthorized_google_account",
    );
    assert.equal(callbackUnauthorized.cookies.get(SESSION_COOKIE_NAME), undefined);
  } finally {
    mutableEnv.APP_ORIGIN = prevOrigin;
  }
});

test("getGoogleOAuthConfig fails closed when required OAuth env vars are missing", () => {
  const mutableEnv = process.env as Record<string, string | undefined>;
  const origId = mutableEnv.GOOGLE_CLIENT_ID;
  delete mutableEnv.GOOGLE_CLIENT_ID;
  try {
    assert.throws(() => getGoogleOAuthConfig(), GoogleOAuthConfigError);
  } finally {
    mutableEnv.GOOGLE_CLIENT_ID = origId;
  }
});

test("Public header Google OAuth self-signup assigns End User only and redirects existing roles to DB dashboards", async () => {
  const mutableEnv = process.env as Record<string, string | undefined>;
  const prevOrigin = mutableEnv.APP_ORIGIN;
  mutableEnv.APP_ORIGIN = "https://anmolsandesh.org";

  try {
    const repo = createInMemoryTestAuthRepository([
      {
        id: "rep-10",
        name: "Field Reporter",
        email: "reporter.bhopal@gmail.com",
        passwordHash: "!OAUTH_NO_PASSWORD!",
        designation: "Reporter",
        role: "reporter",
        permissions: [...ROLE_PERMISSIONS.reporter],
        isActive: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        deletedAt: null,
      },
      {
        id: "suspended-1",
        name: "Suspended Account",
        email: "suspended@gmail.com",
        passwordHash: "!OAUTH_NO_PASSWORD!",
        designation: "Reporter",
        role: "reporter",
        permissions: [...ROLE_PERMISSIONS.reporter],
        isActive: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        deletedAt: null,
      },
    ]);

    const limiter = new SlidingWindowRateLimiter(30, 60_000);

    // 1. Public Sign Up creates strict End User & redirects to /profile
    const pubStart = await handleGoogleAuthStart(
      new Request("http://127.0.0.1:3000/api/auth/google?entry=public&mode=signup&next=/", {
        method: "GET",
      }),
      {
        getRepo: () => repo,
        getGoogleConfig: () => TEST_OAUTH_CONFIG,
        rateLimiter: limiter,
        isProduction: true,
      },
    );
    assert.equal(pubStart.status, 302);
    const pubTxCookie = pubStart.cookies.get(OAUTH_TX_COOKIE_NAME)!;
    const pubState = new URL(pubStart.headers.get("location")!).searchParams.get("state")!;
    const pubNonce = new URL(pubStart.headers.get("location")!).searchParams.get("nonce")!;

    const pubCallback = await handleGoogleAuthCallback(
      new Request(
        `http://127.0.0.1:3000/api/auth/google/callback?code=c1&state=${encodeURIComponent(pubState)}`,
      ),
      {
        getRepo: () => repo,
        getGoogleConfig: () => TEST_OAUTH_CONFIG,
        explicitTxCookie: pubTxCookie.value,
        rateLimiter: limiter,
        isProduction: true,
        exchangeCode: async () => "mock-token",
        verifyIdToken: async (_t, _c, expectedNonce) => {
          assert.equal(expectedNonce, pubNonce);
          return {
            sub: "new-reader-sub-1",
            email: "new.reader@gmail.com",
            emailVerified: true,
            name: "New Public Reader",
          };
        },
      },
    );
    assert.equal(pubCallback.status, 302);
    assert.equal(pubCallback.headers.get("location"), "https://anmolsandesh.org/profile");
    const createdReader = await repo.findUserByEmail("new.reader@gmail.com");
    assert.equal(createdReader?.role, "end_user");
    assert.deepEqual(createdReader?.permissions, []);

    // 2. Assigned Reporter logging in from "/" redirects straight to /reporter
    const repCallback = await handleGoogleAuthCallback(
      new Request(
        `http://127.0.0.1:3000/api/auth/google/callback?code=c2&state=${encodeURIComponent(pubState)}`,
      ),
      {
        getRepo: () => repo,
        getGoogleConfig: () => TEST_OAUTH_CONFIG,
        explicitTxCookie: pubTxCookie.value,
        rateLimiter: limiter,
        isProduction: true,
        exchangeCode: async () => "mock-token-2",
        verifyIdToken: async () => ({
          sub: "reporter-sub-10",
          email: "reporter.bhopal@gmail.com",
          emailVerified: true,
          name: "Field Reporter",
        }),
      },
    );
    assert.equal(repCallback.status, 302);
    assert.equal(repCallback.headers.get("location"), "https://anmolsandesh.org/reporter");

    // 3. Suspended user is blocked cleanly
    const suspCallback = await handleGoogleAuthCallback(
      new Request(
        `http://127.0.0.1:3000/api/auth/google/callback?code=c3&state=${encodeURIComponent(pubState)}`,
      ),
      {
        getRepo: () => repo,
        getGoogleConfig: () => TEST_OAUTH_CONFIG,
        explicitTxCookie: pubTxCookie.value,
        rateLimiter: limiter,
        isProduction: true,
        exchangeCode: async () => "mock-token-3",
        verifyIdToken: async () => ({
          sub: "susp-sub",
          email: "suspended@gmail.com",
          emailVerified: true,
        }),
      },
    );
    assert.equal(suspCallback.status, 302);
    assert.equal(
      suspCallback.headers.get("location"),
      "https://anmolsandesh.org/admin/login?error=account_inactive",
    );
  } finally {
    mutableEnv.APP_ORIGIN = prevOrigin;
  }
});
