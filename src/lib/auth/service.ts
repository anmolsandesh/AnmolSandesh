import {
  LOGIN_LOCKOUT_DURATION_MS,
  LOGIN_MAX_FAILED_ATTEMPTS,
  SESSION_ABSOLUTE_MAX_MS,
  SESSION_IDLE_TTL_MS,
  SESSION_RENEW_THRESHOLD_MS,
} from "./constants";
import { verifyDummyPassword, verifyPassword } from "./password";
import { toAuthenticatedUserDTO, type AuthRepository } from "./repository";
import {
  generateSessionToken,
  hashSessionToken,
  isPlausibleSessionTokenFormat,
} from "./tokens";
import type { AuthenticatedUserDTO, AuthFailureCode } from "./types";

export interface LoginInput {
  email: string;
  password: string;
  ipAddress: string | null;
  userAgent: string | null;
  now?: Date;
}

export type LoginResult =
  | {
      ok: true;
      user: AuthenticatedUserDTO;
      rawSessionToken: string;
      expiresAt: Date;
    }
  | {
      ok: false;
      httpStatus: 400 | 401 | 403 | 422 | 423;
      code: AuthFailureCode;
      message: string;
      retryAfterSeconds?: number;
    };

export type SessionValidationResult =
  | {
      valid: true;
      sessionId: string;
      expiresAt: Date;
      user: AuthenticatedUserDTO;
    }
  | {
      valid: false;
      reason: "MISSING_TOKEN" | "NOT_FOUND" | "REVOKED" | "EXPIRED" | "ACCOUNT_INACTIVE";
    };

const GENERIC_INVALID_CREDENTIALS_MSG = "अमान्य ईमेल या पासवर्ड। कृपया पुनः प्रयास करें।";

export function validateLoginPayload(body: unknown): {
  valid: true;
  email: string;
  password: string;
} | {
  valid: false;
  message: string;
} {
  if (typeof body !== "object" || body === null) {
    return { valid: false, message: "ईमेल और पासवर्ड आवश्यक हैं।" };
  }
  const candidate = body as { email?: unknown; password?: unknown };
  const email = typeof candidate.email === "string" ? candidate.email.trim().toLowerCase() : "";
  const password = typeof candidate.password === "string" ? candidate.password : "";

  if (!email || email.length > 191 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, message: "कृपया मान्य ईमेल पता दर्ज करें।" };
  }
  if (!password || password.length > 256) {
    return { valid: false, message: "कृपया पासवर्ड दर्ज करें।" };
  }
  return { valid: true, email, password };
}

/**
 * Authenticates a CMS user against server repository records with constant-time
 * password checks, lockout throttling, activation verification, and opaque token creation.
 */
export async function authenticateWithPassword(
  repo: AuthRepository,
  input: LoginInput,
): Promise<LoginResult> {
  const now = input.now ?? new Date();
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await repo.findUserByEmail(normalizedEmail);

  if (!user) {
    // Perform equal scrypt work to mitigate user-enumeration timing attacks
    await verifyDummyPassword(input.password);
    return {
      ok: false,
      httpStatus: 401,
      code: "INVALID_CREDENTIALS",
      message: GENERIC_INVALID_CREDENTIALS_MSG,
    };
  }

  // Enforce lockout window before verifying password
  if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000),
    );
    await repo.writeAuditLog({
      actorUserId: user.id,
      actorName: user.name,
      actorRoleSlug: user.role,
      action: "auth.login.blocked_lockout",
      entityId: user.id,
      entityLabel: user.email,
      status: "warning",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return {
      ok: false,
      httpStatus: 423,
      code: "ACCOUNT_LOCKED",
      message: "अनेक असफल प्रयासों के कारण खाता अस्थायी रूप से लॉक है। कुछ समय बाद प्रयास करें।",
      retryAfterSeconds,
    };
  }

  // Enforce account activation before issuing sessions
  if (!user.isActive) {
    await verifyDummyPassword(input.password);
    await repo.writeAuditLog({
      actorUserId: user.id,
      actorName: user.name,
      actorRoleSlug: user.role,
      action: "auth.login.inactive_account",
      entityId: user.id,
      entityLabel: user.email,
      status: "warning",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return {
      ok: false,
      httpStatus: 401,
      code: "ACCOUNT_INACTIVE",
      message: GENERIC_INVALID_CREDENTIALS_MSG,
    };
  }

  const passwordValid = user.passwordHash.startsWith("!")
    ? (await verifyDummyPassword(input.password), false)
    : await verifyPassword(input.password, user.passwordHash);
  if (!passwordValid) {
    const nextAttempts = user.failedLoginAttempts + 1;
    const shouldLock = nextAttempts >= LOGIN_MAX_FAILED_ATTEMPTS;
    const lockedUntil = shouldLock
      ? new Date(now.getTime() + LOGIN_LOCKOUT_DURATION_MS)
      : null;

    await repo.incrementFailedLogin(user.id, nextAttempts, lockedUntil);
    await repo.writeAuditLog({
      actorUserId: user.id,
      actorName: user.name,
      actorRoleSlug: user.role,
      action: shouldLock ? "auth.account.locked" : "auth.login.failed",
      entityId: user.id,
      entityLabel: user.email,
      status: "warning",
      details: shouldLock ? `Locked after ${nextAttempts} attempts` : undefined,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });

    return {
      ok: false,
      httpStatus: 401,
      code: "INVALID_CREDENTIALS",
      message: GENERIC_INVALID_CREDENTIALS_MSG,
    };
  }

  const rawSessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawSessionToken);
  const expiresAt = new Date(now.getTime() + SESSION_IDLE_TTL_MS);

  await repo.resetLoginFailuresAndMarkLogin(user.id, now);
  await repo.createSession({
    userId: user.id,
    tokenHash,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    expiresAt,
  });

  await repo.writeAuditLog({
    actorUserId: user.id,
    actorName: user.name,
    actorRoleSlug: user.role,
    action: "auth.login.success",
    entityId: user.id,
    entityLabel: user.email,
    status: "success",
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  const updatedUser = toAuthenticatedUserDTO({
    ...user,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: now,
  });

  return {
    ok: true,
    user: updatedUser,
    rawSessionToken,
    expiresAt,
  };
}

/**
 * Verifies an opaque session cookie token against stored SHA-256 DB session hashes,
 * enforcing revocation, expiration, absolute max lifetime, and active-user checks.
 */
export async function validateSessionToken(
  repo: AuthRepository,
  rawToken: string | undefined,
  now = new Date(),
): Promise<SessionValidationResult> {
  if (!isPlausibleSessionTokenFormat(rawToken)) {
    return { valid: false, reason: "MISSING_TOKEN" };
  }

  const tokenHash = hashSessionToken(rawToken);
  const record = await repo.findSessionWithUserByTokenHash(tokenHash);
  if (!record) {
    return { valid: false, reason: "NOT_FOUND" };
  }

  const { session, user } = record;
  if (session.revokedAt) {
    return { valid: false, reason: "REVOKED" };
  }

  const nowMs = now.getTime();
  if (session.expiresAt.getTime() <= nowMs) {
    return { valid: false, reason: "EXPIRED" };
  }

  const absoluteCapMs = session.createdAt.getTime() + SESSION_ABSOLUTE_MAX_MS;
  if (nowMs >= absoluteCapMs) {
    await repo.revokeSessionById(session.id, now);
    return { valid: false, reason: "EXPIRED" };
  }

  if (!user.isActive || user.deletedAt) {
    await repo.revokeAllUserSessions(user.id, now);
    return { valid: false, reason: "ACCOUNT_INACTIVE" };
  }

  // Sliding expiration renewal capped at SESSION_ABSOLUTE_MAX_MS
  let effectiveExpiresAt = session.expiresAt;
  const remainingMs = session.expiresAt.getTime() - nowMs;
  if (remainingMs < SESSION_RENEW_THRESHOLD_MS) {
    const candidateMs = Math.min(nowMs + SESSION_IDLE_TTL_MS, absoluteCapMs);
    if (candidateMs > session.expiresAt.getTime()) {
      effectiveExpiresAt = new Date(candidateMs);
      await repo.updateSessionExpiry(session.id, effectiveExpiresAt, now);
    }
  }

  return {
    valid: true,
    sessionId: session.id,
    expiresAt: effectiveExpiresAt,
    user: toAuthenticatedUserDTO(user),
  };
}

export async function logoutByToken(
  repo: AuthRepository,
  rawToken: string | undefined,
  context: { ipAddress: string | null; userAgent: string | null },
  now = new Date(),
): Promise<boolean> {
  if (!isPlausibleSessionTokenFormat(rawToken)) {
    return false;
  }

  const tokenHash = hashSessionToken(rawToken);
  const record = await repo.findSessionWithUserByTokenHash(tokenHash);
  if (!record || record.session.revokedAt) {
    return false;
  }

  await repo.revokeSessionById(record.session.id, now);
  await repo.writeAuditLog({
    actorUserId: record.user.id,
    actorName: record.user.name,
    actorRoleSlug: record.user.role,
    action: "auth.logout",
    entityId: record.session.id,
    entityLabel: record.user.email,
    status: "info",
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  return true;
}

export interface VerifiedGoogleIdentityInput {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  avatarUrl?: string | null;
  allowedAdminEmail: string;
  allowPublicSignup?: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  now?: Date;
}

/**
 * Authenticates an existing CMS user, assigned Reporter, or End User via cryptographically
 * verified Google OIDC identity. When `allowPublicSignup` is true (public site entry), unknown
 * verified non-admin Google emails self-register strictly as `end_user` (zero CMS permissions).
 * Google auth alone NEVER creates or elevates Admin, Reporter, or Master Admin privileges.
 */
export async function authenticateWithGoogleIdentity(
  repo: AuthRepository,
  input: VerifiedGoogleIdentityInput,
): Promise<LoginResult> {
  const now = input.now ?? new Date();
  const normalizedEmail = input.email.trim().toLowerCase();
  const normalizedAllowed = input.allowedAdminEmail.trim().toLowerCase();

  if (!input.emailVerified) {
    await repo.writeAuditLog({
      actorUserId: null,
      actorName: normalizedEmail || "Google OAuth",
      actorRoleSlug: "anonymous",
      action: "auth.google.email_unverified",
      entityLabel: normalizedEmail || "unknown",
      status: "warning",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return {
      ok: false,
      httpStatus: 403,
      code: "EMAIL_NOT_VERIFIED",
      message: "आपके Google खाते का ईमेल सत्यापित नहीं है।",
    };
  }

  let user = await repo.findUserByEmail(normalizedEmail);

  if (!user) {
    // Master Admin / allowlisted admin email must always be pre-bootstrapped, never auto-created
    if (normalizedAllowed && normalizedEmail === normalizedAllowed) {
      await repo.writeAuditLog({
        actorUserId: null,
        actorName: normalizedEmail,
        actorRoleSlug: "anonymous",
        action: "auth.google.account_not_found",
        entityLabel: normalizedEmail,
        status: "warning",
        details: "Authorized email has not been bootstrapped in users table",
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });
      return {
        ok: false,
        httpStatus: 403,
        code: "ACCOUNT_NOT_BOOTSTRAPPED",
        message: "प्रशासक खाता डेटाबेस में सक्रिय नहीं है। कृपया पहले एडमिन बूटस्ट्रैप पूर्ण करें।",
      };
    }

    if (!input.allowPublicSignup) {
      await repo.writeAuditLog({
        actorUserId: null,
        actorName: normalizedEmail || "Unauthorized Google User",
        actorRoleSlug: "anonymous",
        action: "auth.google.unauthorized",
        entityLabel: normalizedEmail || "unknown",
        status: "warning",
        details: "Google account rejected by strict admin-portal allowlist",
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
      });
      return {
        ok: false,
        httpStatus: 403,
        code: "UNAUTHORIZED_GOOGLE_ACCOUNT",
        message: "यह Google खाता अनमोल संदेश प्रशासन के लिए अधिकृत नहीं है।",
      };
    }

    // Public self-signup creates strictly an End User with zero CMS privileges
    user = await repo.createSelfRegisteredEndUser({
      name: input.name ?? normalizedEmail.split("@")[0] ?? "पाठक",
      email: normalizedEmail,
      googleSub: input.sub,
      avatarUrl: input.avatarUrl ?? null,
      verifiedAt: now,
    });

    await repo.writeAuditLog({
      actorUserId: user.id,
      actorName: user.name,
      actorRoleSlug: user.role,
      action: "auth.google.public_signup",
      entityId: user.id,
      entityLabel: user.email,
      status: "info",
      details: "Self-registered public Google account defaulted strictly to end_user",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 1000),
    );
    await repo.writeAuditLog({
      actorUserId: user.id,
      actorName: user.name,
      actorRoleSlug: user.role,
      action: "auth.google.blocked_lockout",
      entityId: user.id,
      entityLabel: user.email,
      status: "warning",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return {
      ok: false,
      httpStatus: 423,
      code: "ACCOUNT_LOCKED",
      message: "खाता अस्थायी रूप से लॉक है। कृपया कुछ समय बाद प्रयास करें।",
      retryAfterSeconds,
    };
  }

  if (!user.isActive) {
    await repo.writeAuditLog({
      actorUserId: user.id,
      actorName: user.name,
      actorRoleSlug: user.role,
      action: "auth.google.inactive_account",
      entityId: user.id,
      entityLabel: user.email,
      status: "warning",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return {
      ok: false,
      httpStatus: 403,
      code: "ACCOUNT_INACTIVE",
      message: "यह प्रशासक खाता निष्क्रिय कर दिया गया है।",
    };
  }

  if (user.googleSub && user.googleSub !== input.sub) {
    await repo.writeAuditLog({
      actorUserId: user.id,
      actorName: user.name,
      actorRoleSlug: user.role,
      action: "auth.google.subject_mismatch",
      entityId: user.id,
      entityLabel: user.email,
      status: "warning",
      details: "Google account subject ID did not match linked user identity",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    return {
      ok: false,
      httpStatus: 403,
      code: "GOOGLE_SUBJECT_MISMATCH",
      message: "Google खाता पहचान सत्यापन विफल रहा।",
    };
  }

  if (!user.googleSub) {
    await repo.linkGoogleIdentity(user.id, input.sub, now, input.avatarUrl ?? null);
    await repo.writeAuditLog({
      actorUserId: user.id,
      actorName: user.name,
      actorRoleSlug: user.role,
      action: "auth.google.identity_linked",
      entityId: user.id,
      entityLabel: user.email,
      status: "info",
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
  }

  const rawSessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawSessionToken);
  const expiresAt = new Date(now.getTime() + SESSION_IDLE_TTL_MS);

  await repo.resetLoginFailuresAndMarkLogin(user.id, now);
  await repo.createSession({
    userId: user.id,
    tokenHash,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    expiresAt,
  });

  await repo.writeAuditLog({
    actorUserId: user.id,
    actorName: user.name,
    actorRoleSlug: user.role,
    action: "auth.google.login_success",
    entityId: user.id,
    entityLabel: user.email,
    status: "success",
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  const updatedUser = toAuthenticatedUserDTO({
    ...user,
    googleSub: user.googleSub ?? input.sub,
    emailVerifiedAt: user.emailVerifiedAt ?? now,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: now,
  });

  return {
    ok: true,
    user: updatedUser,
    rawSessionToken,
    expiresAt,
  };
}
