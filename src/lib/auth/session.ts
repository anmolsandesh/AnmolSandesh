import "server-only";

import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME } from "./constants";
import {
  AuthConfigurationError,
  resolveProductionAuthRepository,
} from "./repository";
import { validateSessionToken } from "./service";
import { isPlausibleSessionTokenFormat } from "./tokens";
import type { AuthenticatedUserDTO } from "./types";

export interface ServerSessionLookupResult {
  authenticated: boolean;
  user: AuthenticatedUserDTO | null;
  sessionId: string | null;
  expiresAt: string | null;
  reason:
    | "VALID"
    | "UNAUTHENTICATED"
    | "EXPIRED"
    | "REVOKED"
    | "ACCOUNT_INACTIVE"
    | "AUTH_STORAGE_UNAVAILABLE";
}

export function buildSessionCookieConfig(expiresAt: Date) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

export function buildClearSessionCookieConfig() {
  return {
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  };
}

export async function setServerSessionCookie(
  rawToken: string,
  expiresAt: Date,
): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, buildSessionCookieConfig(expiresAt));
}

export async function clearServerSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(buildClearSessionCookieConfig());
}

/**
 * Resolves the verified server session for Server Components & Route Handlers
 * using Next.js 16 async `cookies()`. Fails closed (`authenticated: false`)
 * whenever the database is unconfigured, unreachable, or session invalid.
 */
export async function getServerSession(): Promise<ServerSessionLookupResult> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!isPlausibleSessionTokenFormat(rawToken)) {
    return {
      authenticated: false,
      user: null,
      sessionId: null,
      expiresAt: null,
      reason: "UNAUTHENTICATED",
    };
  }

  try {
    const repo = resolveProductionAuthRepository();
    const validation = await validateSessionToken(repo, rawToken);
    if (!validation.valid) {
      const reason =
        validation.reason === "EXPIRED"
          ? "EXPIRED"
          : validation.reason === "REVOKED"
            ? "REVOKED"
            : validation.reason === "ACCOUNT_INACTIVE"
              ? "ACCOUNT_INACTIVE"
              : "UNAUTHENTICATED";
      return {
        authenticated: false,
        user: null,
        sessionId: null,
        expiresAt: null,
        reason,
      };
    }

    return {
      authenticated: true,
      user: validation.user,
      sessionId: validation.sessionId,
      expiresAt: validation.expiresAt.toISOString(),
      reason: "VALID",
    };
  } catch (error: unknown) {
    if (error instanceof AuthConfigurationError) {
      return {
        authenticated: false,
        user: null,
        sessionId: null,
        expiresAt: null,
        reason: "AUTH_STORAGE_UNAVAILABLE",
      };
    }
    return {
      authenticated: false,
      user: null,
      sessionId: null,
      expiresAt: null,
      reason: "AUTH_STORAGE_UNAVAILABLE",
    };
  }
}
