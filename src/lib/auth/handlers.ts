import { NextResponse } from "next/server";
import {
  OAUTH_TX_COOKIE_NAME,
  OAUTH_TX_TTL_MS,
  SESSION_COOKIE_NAME,
} from "./constants";
import { validateAuthMutationRequest } from "./csrf";
import {
  buildGoogleAuthorizationUrl,
  createOAuthTransaction,
  exchangeGoogleAuthCodeForIdToken,
  getGoogleOAuthConfig,
  GoogleOAuthConfigError,
  GoogleOAuthTokenError,
  verifyGoogleIdToken,
  verifyOAuthTransactionCookie,
  type GoogleOAuthConfig,
  type VerifiedGoogleClaims,
} from "./google";
import { extractClientIp, loginIpRateLimiter, type SlidingWindowRateLimiter } from "./rate-limit";
import { AuthConfigurationError, type AuthRepository } from "./repository";
import { resolvePostLoginDestination } from "./route-guard";
import {
  authenticateWithGoogleIdentity,
  authenticateWithPassword,
  logoutByToken,
  validateLoginPayload,
  validateSessionToken,
} from "./service";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
} as const;

export interface AuthHandlerDeps {
  getRepo: () => AuthRepository;
  rateLimiter?: SlidingWindowRateLimiter;
  isProduction?: boolean;
}

export interface GoogleOAuthHandlerDeps extends AuthHandlerDeps {
  getGoogleConfig?: () => GoogleOAuthConfig;
  exchangeCode?: (
    config: GoogleOAuthConfig,
    code: string,
    codeVerifier: string,
  ) => Promise<string>;
  verifyIdToken?: (
    idToken: string,
    config: GoogleOAuthConfig,
    expectedNonce: string,
  ) => Promise<VerifiedGoogleClaims>;
  explicitTxCookie?: string;
}

export function resolvePublicBaseOrigin(request: Request): string {
  const configured = process.env.APP_ORIGIN?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fallback to request headers
    }
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
  const host = (forwardedHost || request.headers.get("host"))?.trim();
  if (host) {
    const proto =
      request.headers.get("x-forwarded-proto")?.trim() ||
      (process.env.NODE_ENV === "production" ? "https" : "http");
    try {
      return new URL(`${proto}://${host}`).origin;
    } catch {
      // Fallback to request.url
    }
  }

  return new URL(request.url).origin;
}

function readCookieFromHeader(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export async function handleLoginPost(
  request: Request,
  deps: AuthHandlerDeps,
): Promise<NextResponse> {
  const csrfCheck = validateAuthMutationRequest(request);
  if (!csrfCheck.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: csrfCheck.code ?? "CSRF_ORIGIN_MISMATCH",
          message:
            csrfCheck.code === "INVALID_CONTENT_TYPE"
              ? "अनुरोध सामग्री प्रकार application/json होना आवश्यक है।"
              : "अमान्य अनुरोध स्रोत (CSRF सुरक्षा जांच विफल)।",
        },
      },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const clientIp = extractClientIp(request);
  const limiter = deps.rateLimiter ?? loginIpRateLimiter;
  const throttle = limiter.check(clientIp ?? "unknown");
  if (!throttle.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "RATE_LIMITED",
          message: "बहुत अधिक लॉगिन प्रयास। कृपया कुछ मिनट बाद पुनः प्रयास करें।",
        },
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(throttle.retryAfterSeconds),
        },
      },
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = await request.json();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_JSON",
          message: "अमान्य JSON अनुरोध।",
        },
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const validation = validateLoginPayload(parsedBody);
  if (!validation.valid) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: validation.message,
        },
      },
      { status: 422, headers: NO_STORE_HEADERS },
    );
  }

  let repo: AuthRepository;
  try {
    repo = deps.getRepo();
  } catch (error: unknown) {
    const isConfigErr = error instanceof AuthConfigurationError;
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "AUTH_STORAGE_UNAVAILABLE",
          message: isConfigErr
            ? "डेटाबेस प्रमाणीकरण अभी सक्रिय नहीं है (MySQL / DATA_SOURCE_MODE=mysql कॉन्फ़िगर करें)।"
            : "प्रमाणीकरण सेवा अस्थायी रूप से अनुपलब्ध है।",
        },
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const result = await authenticateWithPassword(repo, {
      email: validation.email,
      password: validation.password,
      ipAddress: clientIp,
      userAgent: request.headers.get("user-agent"),
    });

    if (!result.ok) {
      const headers: Record<string, string> = { ...NO_STORE_HEADERS };
      if (result.retryAfterSeconds) {
        headers["Retry-After"] = String(result.retryAfterSeconds);
      }
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: result.code,
            message: result.message,
          },
        },
        { status: result.httpStatus, headers },
      );
    }

    const response = NextResponse.json(
      {
        ok: true,
        data: {
          user: result.user,
          expiresAt: result.expiresAt.toISOString(),
          redirectTo: resolvePostLoginDestination(result.user),
        },
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );

    const isProd = deps.isProduction ?? process.env.NODE_ENV === "production";
    response.cookies.set(SESSION_COOKIE_NAME, result.rawSessionToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      expires: result.expiresAt,
    });

    return response;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "AUTH_STORAGE_UNAVAILABLE",
          message: "प्रमाणीकरण सेवा से कनेक्शन विफल हुआ। कृपया डेटाबेस स्थिति जांचें।",
        },
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}

export async function handleLogoutPost(
  request: Request,
  deps: AuthHandlerDeps,
  explicitToken?: string,
): Promise<NextResponse> {
  const csrfCheck = validateAuthMutationRequest(request);
  if (!csrfCheck.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: csrfCheck.code ?? "CSRF_ORIGIN_MISMATCH",
          message: "अमान्य अनुरोध स्रोत (CSRF सुरक्षा जांच विफल)।",
        },
      },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const rawToken =
    explicitToken ??
    readCookieFromHeader(request.headers.get("cookie"), SESSION_COOKIE_NAME);

  let revoked = false;
  try {
    const repo = deps.getRepo();
    revoked = await logoutByToken(repo, rawToken, {
      ipAddress: extractClientIp(request),
      userAgent: request.headers.get("user-agent"),
    });
  } catch {
    // Even if storage is unavailable, still expire the browser session cookie cleanly
    revoked = false;
  }

  const response = NextResponse.json(
    {
      ok: true,
      data: {
        loggedOut: true,
        revoked,
      },
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );

  const isProd = deps.isProduction ?? process.env.NODE_ENV === "production";
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });

  return response;
}

export async function handleSessionGet(
  request: Request,
  deps: AuthHandlerDeps,
  explicitToken?: string,
): Promise<NextResponse> {
  let isOptional = false;
  try {
    isOptional = new URL(request.url).searchParams.get("optional") === "1";
  } catch {
    isOptional = false;
  }

  const unauthenticatedOptionalResponse = () =>
    NextResponse.json(
      {
        ok: true,
        data: {
          authenticated: false,
          user: null,
        },
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );

  const rawToken =
    explicitToken ??
    readCookieFromHeader(request.headers.get("cookie"), SESSION_COOKIE_NAME);

  if (!rawToken) {
    if (isOptional) return unauthenticatedOptionalResponse();
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNAUTHENTICATED",
          message: "कोई सक्रिय सत्र उपलब्ध नहीं है।",
        },
      },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  let repo: AuthRepository;
  try {
    repo = deps.getRepo();
  } catch {
    if (isOptional) return unauthenticatedOptionalResponse();
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "AUTH_STORAGE_UNAVAILABLE",
          message: "प्रमाणीकरण डेटाबेस कॉन्फ़िगर नहीं है।",
        },
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const validation = await validateSessionToken(repo, rawToken);
    if (!validation.valid) {
      if (isOptional) return unauthenticatedOptionalResponse();
      return NextResponse.json(
        {
          ok: false,
          error: {
            code: "UNAUTHENTICATED",
            message: "सत्र अमान्य या समाप्त हो चुका है। कृपया पुनः लॉगिन करें।",
          },
        },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        data: {
          authenticated: true,
          expiresAt: validation.expiresAt.toISOString(),
          user: validation.user,
        },
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    if (isOptional) return unauthenticatedOptionalResponse();
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "AUTH_STORAGE_UNAVAILABLE",
          message: "सत्र सत्यापन के दौरान डेटाबेस त्रुटि हुई।",
        },
      },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}

function redirectToLoginError(
  baseOrigin: string,
  errorCode: string,
  clearTxCookie: boolean,
  isProd: boolean,
): NextResponse {
  const target = new URL("/admin/login", baseOrigin);
  target.searchParams.set("error", errorCode);
  const res = NextResponse.redirect(target, { status: 302 });
  res.headers.set("Cache-Control", NO_STORE_HEADERS["Cache-Control"]);
  if (clearTxCookie) {
    res.cookies.set(OAUTH_TX_COOKIE_NAME, "", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      expires: new Date(0),
      maxAge: 0,
    });
  }
  return res;
}

export async function handleGoogleAuthStart(
  request: Request,
  deps: GoogleOAuthHandlerDeps,
): Promise<NextResponse> {
  const isProd = deps.isProduction ?? process.env.NODE_ENV === "production";
  const baseOrigin = resolvePublicBaseOrigin(request);

  const clientIp = extractClientIp(request);
  const limiter = deps.rateLimiter ?? loginIpRateLimiter;
  const throttle = limiter.check(clientIp ?? "unknown");
  if (!throttle.allowed) {
    return redirectToLoginError(baseOrigin, "rate_limited", false, isProd);
  }

  let googleConfig: GoogleOAuthConfig;
  try {
    googleConfig = (deps.getGoogleConfig ?? getGoogleOAuthConfig)();
  } catch (error: unknown) {
    if (error instanceof GoogleOAuthConfigError) {
      return redirectToLoginError(baseOrigin, "oauth_not_configured", false, isProd);
    }
    return redirectToLoginError(baseOrigin, "oauth_not_configured", false, isProd);
  }

  // Ensure DB auth repository is configured before leaving for Google
  try {
    deps.getRepo();
  } catch {
    return redirectToLoginError(baseOrigin, "auth_storage_unavailable", false, isProd);
  }

  const reqUrl = new URL(request.url);
  const entryParam = reqUrl.searchParams.get("entry");
  const modeParam = reqUrl.searchParams.get("mode");
  const entryMode =
    entryParam === "public" || modeParam === "signup" || modeParam === "login"
      ? "public"
      : "admin";
  const { tx, signedCookieValue } = createOAuthTransaction(
    googleConfig,
    reqUrl.searchParams.get("next"),
    Date.now(),
    entryMode,
  );
  const googleAuthUrl = buildGoogleAuthorizationUrl(googleConfig, tx);

  const response = NextResponse.redirect(googleAuthUrl, { status: 302 });
  response.headers.set("Cache-Control", NO_STORE_HEADERS["Cache-Control"]);
  response.cookies.set(OAUTH_TX_COOKIE_NAME, signedCookieValue, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(OAUTH_TX_TTL_MS / 1000),
    expires: new Date(tx.exp),
  });
  return response;
}

export async function handleGoogleAuthCallback(
  request: Request,
  deps: GoogleOAuthHandlerDeps,
): Promise<NextResponse> {
  const isProd = deps.isProduction ?? process.env.NODE_ENV === "production";
  const baseOrigin = resolvePublicBaseOrigin(request);

  const clientIp = extractClientIp(request);
  const limiter = deps.rateLimiter ?? loginIpRateLimiter;
  const throttle = limiter.check(clientIp ?? "unknown");
  if (!throttle.allowed) {
    return redirectToLoginError(baseOrigin, "rate_limited", true, isProd);
  }

  let googleConfig: GoogleOAuthConfig;
  try {
    googleConfig = (deps.getGoogleConfig ?? getGoogleOAuthConfig)();
  } catch {
    return redirectToLoginError(baseOrigin, "oauth_not_configured", true, isProd);
  }

  let repo: AuthRepository;
  try {
    repo = deps.getRepo();
  } catch {
    return redirectToLoginError(baseOrigin, "auth_storage_unavailable", true, isProd);
  }

  const reqUrl = new URL(request.url);
  const providerError = reqUrl.searchParams.get("error");
  if (providerError) {
    if (providerError === "access_denied") {
      return redirectToLoginError(baseOrigin, "google_cancelled", true, isProd);
    }
    return redirectToLoginError(baseOrigin, "oauth_provider_error", true, isProd);
  }

  const code = reqUrl.searchParams.get("code")?.trim();
  const returnedState = reqUrl.searchParams.get("state")?.trim();
  const rawTxCookie =
    deps.explicitTxCookie ??
    readCookieFromHeader(request.headers.get("cookie"), OAUTH_TX_COOKIE_NAME);

  const tx = verifyOAuthTransactionCookie(googleConfig, rawTxCookie, returnedState);
  if (!code || !tx) {
    await repo
      .writeAuditLog({
        actorUserId: null,
        actorName: "Google OAuth Callback",
        actorRoleSlug: "anonymous",
        action: "auth.google.state_invalid",
        entityLabel: "oauth-callback",
        status: "warning",
        ipAddress: clientIp,
        userAgent: request.headers.get("user-agent"),
      })
      .catch(() => {});
    return redirectToLoginError(baseOrigin, "oauth_state_invalid", true, isProd);
  }

  try {
    const exchangeCode = deps.exchangeCode ?? exchangeGoogleAuthCodeForIdToken;
    const verifyIdToken =
      deps.verifyIdToken ??
      ((token: string, cfg: GoogleOAuthConfig, nonce: string) =>
        verifyGoogleIdToken(token, cfg, nonce));

    const idToken = await exchangeCode(googleConfig, code, tx.codeVerifier);
    const claims = await verifyIdToken(idToken, googleConfig, tx.nonce);

    const authResult = await authenticateWithGoogleIdentity(repo, {
      sub: claims.sub,
      email: claims.email,
      emailVerified: claims.emailVerified,
      name: claims.name,
      avatarUrl: claims.picture ?? null,
      allowedAdminEmail: googleConfig.allowedAdminEmail,
      allowPublicSignup: tx.entryMode === "public",
      ipAddress: clientIp,
      userAgent: request.headers.get("user-agent"),
    });

    if (!authResult.ok) {
      return redirectToLoginError(
        baseOrigin,
        authResult.code.toLowerCase(),
        true,
        isProd,
      );
    }

    const destinationPath = resolvePostLoginDestination(authResult.user, tx.nextPath);
    const successUrl = new URL(destinationPath, baseOrigin);
    const response = NextResponse.redirect(successUrl, { status: 302 });
    response.headers.set("Cache-Control", NO_STORE_HEADERS["Cache-Control"]);

    // Clear short-lived OAuth transaction cookie and set HTTP-only session cookie
    response.cookies.set(OAUTH_TX_COOKIE_NAME, "", {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      expires: new Date(0),
      maxAge: 0,
    });
    response.cookies.set(SESSION_COOKIE_NAME, authResult.rawSessionToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      expires: authResult.expiresAt,
    });

    return response;
  } catch (error: unknown) {
    if (error instanceof GoogleOAuthTokenError) {
      await repo
        .writeAuditLog({
          actorUserId: null,
          actorName: "Google OAuth Callback",
          actorRoleSlug: "anonymous",
          action: "auth.google.token_invalid",
          entityLabel: "oauth-token",
          status: "warning",
          details: error.message,
          ipAddress: clientIp,
          userAgent: request.headers.get("user-agent"),
        })
        .catch(() => {});
      return redirectToLoginError(baseOrigin, "oauth_token_invalid", true, isProd);
    }
    return redirectToLoginError(baseOrigin, "auth_storage_unavailable", true, isProd);
  }
}
