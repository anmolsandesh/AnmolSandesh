import crypto from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { OAUTH_TX_TTL_MS } from "./constants";
import { sanitizeAdminNextPath, sanitizeAppNextPath } from "./route-guard";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS_ENDPOINT = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

let cachedGoogleJwks: JWTVerifyGetKey | null = null;

function getDefaultGoogleJwks(): JWTVerifyGetKey {
  if (!cachedGoogleJwks) {
    cachedGoogleJwks = createRemoteJWKSet(new URL(GOOGLE_JWKS_ENDPOINT));
  }
  return cachedGoogleJwks;
}

export class GoogleOAuthConfigError extends Error {
  readonly code = "OAUTH_NOT_CONFIGURED" as const;
  constructor(message: string) {
    super(message);
    this.name = "GoogleOAuthConfigError";
  }
}

export class GoogleOAuthTokenError extends Error {
  readonly code = "OAUTH_TOKEN_INVALID" as const;
  constructor(message: string) {
    super(message);
    this.name = "GoogleOAuthTokenError";
  }
}

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  allowedAdminEmail: string;
  stateSigningKey: Buffer;
}

export type OAuthEntryMode = "public" | "admin";

export interface OAuthTransactionPayload {
  state: string;
  nonce: string;
  codeVerifier: string;
  nextPath: string;
  entryMode?: OAuthEntryMode;
  iat: number;
  exp: number;
}

export interface VerifiedGoogleClaims {
  sub: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  picture?: string;
}

function deriveStateSigningKey(secretMaterial: string): Buffer {
  return crypto
    .createHmac("sha256", "anmol-sandesh:google-oauth-tx:v1")
    .update(secretMaterial, "utf8")
    .digest();
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Resolves and validates Google OAuth 2.0 runtime configuration without falling back
 * to defaults or open allowlists.
 */
export function getGoogleOAuthConfig(): GoogleOAuthConfig {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim() ?? "";
  const allowedAdminEmail = process.env.ADMIN_ALLOWED_EMAIL?.trim().toLowerCase() ?? "";
  const explicitStateSecret = process.env.OAUTH_STATE_SECRET?.trim() ?? "";

  if (!clientId || !clientSecret || !redirectUri || !allowedAdminEmail) {
    throw new GoogleOAuthConfigError(
      "Google OAuth environment variables (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI, ADMIN_ALLOWED_EMAIL) are not fully configured.",
    );
  }

  let parsedRedirect: URL;
  try {
    parsedRedirect = new URL(redirectUri);
  } catch {
    throw new GoogleOAuthConfigError("GOOGLE_REDIRECT_URI is not a valid URL.");
  }

  const isLocalHttp =
    parsedRedirect.protocol === "http:" &&
    (parsedRedirect.hostname === "localhost" || parsedRedirect.hostname === "127.0.0.1");
  if (parsedRedirect.protocol !== "https:" && !isLocalHttp) {
    throw new GoogleOAuthConfigError("GOOGLE_REDIRECT_URI must use HTTPS.");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(allowedAdminEmail)) {
    throw new GoogleOAuthConfigError("ADMIN_ALLOWED_EMAIL is not a valid email address.");
  }

  return {
    clientId,
    clientSecret,
    redirectUri: parsedRedirect.toString(),
    allowedAdminEmail,
    stateSigningKey: deriveStateSigningKey(explicitStateSecret || clientSecret),
  };
}

export function createOAuthTransaction(
  config: GoogleOAuthConfig,
  requestedNext?: string | null,
  nowMs = Date.now(),
  entryMode: OAuthEntryMode = "admin",
): {
  tx: OAuthTransactionPayload;
  signedCookieValue: string;
} {
  const safeNext =
    entryMode === "public"
      ? sanitizeAppNextPath(requestedNext, "/")
      : sanitizeAdminNextPath(requestedNext);

  const tx: OAuthTransactionPayload = {
    state: crypto.randomBytes(32).toString("base64url"),
    nonce: crypto.randomBytes(32).toString("base64url"),
    codeVerifier: crypto.randomBytes(32).toString("base64url"),
    nextPath: safeNext,
    entryMode,
    iat: nowMs,
    exp: nowMs + OAUTH_TX_TTL_MS,
  };

  const encodedPayload = Buffer.from(JSON.stringify(tx), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", config.stateSigningKey)
    .update(encodedPayload, "utf8")
    .digest("base64url");

  return {
    tx,
    signedCookieValue: `${encodedPayload}.${sig}`,
  };
}

export function verifyOAuthTransactionCookie(
  config: GoogleOAuthConfig,
  rawCookieValue: string | undefined,
  returnedState: string | null | undefined,
  nowMs = Date.now(),
): OAuthTransactionPayload | null {
  if (!rawCookieValue || !returnedState) return null;
  const dotIdx = rawCookieValue.indexOf(".");
  if (dotIdx <= 0 || dotIdx >= rawCookieValue.length - 1) return null;

  const encodedPayload = rawCookieValue.slice(0, dotIdx);
  const providedSig = rawCookieValue.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac("sha256", config.stateSigningKey)
    .update(encodedPayload, "utf8")
    .digest("base64url");

  if (!timingSafeStringEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    ) as Partial<OAuthTransactionPayload>;

    if (
      typeof parsed.state !== "string" ||
      typeof parsed.nonce !== "string" ||
      typeof parsed.codeVerifier !== "string" ||
      typeof parsed.nextPath !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (nowMs > parsed.exp) {
      return null;
    }

    if (!timingSafeStringEqual(parsed.state, returnedState)) {
      return null;
    }

    const mode: OAuthEntryMode = parsed.entryMode === "public" ? "public" : "admin";
    return {
      state: parsed.state,
      nonce: parsed.nonce,
      codeVerifier: parsed.codeVerifier,
      nextPath:
        mode === "public"
          ? sanitizeAppNextPath(parsed.nextPath, "/")
          : sanitizeAdminNextPath(parsed.nextPath),
      entryMode: mode,
      iat: typeof parsed.iat === "number" ? parsed.iat : nowMs,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function buildGoogleAuthorizationUrl(
  config: GoogleOAuthConfig,
  tx: OAuthTransactionPayload,
): string {
  const codeChallenge = crypto
    .createHash("sha256")
    .update(tx.codeVerifier, "utf8")
    .digest("base64url");

  const authUrl = new URL(GOOGLE_AUTH_ENDPOINT);
  authUrl.searchParams.set("client_id", config.clientId);
  authUrl.searchParams.set("redirect_uri", config.redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", tx.state);
  authUrl.searchParams.set("nonce", tx.nonce);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");
  return authUrl.toString();
}

export async function exchangeGoogleAuthCodeForIdToken(
  config: GoogleOAuthConfig,
  code: string,
  codeVerifier: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const form = new URLSearchParams();
  form.set("code", code);
  form.set("client_id", config.clientId);
  form.set("client_secret", config.clientSecret);
  form.set("redirect_uri", config.redirectUri);
  form.set("grant_type", "authorization_code");
  form.set("code_verifier", codeVerifier);

  const response = await fetchImpl(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: form.toString(),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new GoogleOAuthTokenError("Google token exchange failed.");
  }

  const payload = (await response.json().catch(() => null)) as {
    id_token?: unknown;
  } | null;

  // Intentionally extract ONLY id_token and discard access/refresh tokens
  if (!payload || typeof payload.id_token !== "string" || payload.id_token.length < 20) {
    throw new GoogleOAuthTokenError("Google token response missing id_token.");
  }

  return payload.id_token;
}

export async function verifyGoogleIdToken(
  idToken: string,
  config: Pick<GoogleOAuthConfig, "clientId">,
  expectedNonce: string,
  jwks: JWTVerifyGetKey = getDefaultGoogleJwks(),
  nowDate?: Date,
): Promise<VerifiedGoogleClaims> {
  try {
    const { payload } = await jwtVerify(idToken, jwks, {
      issuer: GOOGLE_ISSUERS,
      audience: config.clientId,
      clockTolerance: 30,
      ...(nowDate ? { currentDate: nowDate } : {}),
    });

    const tokenNonce = typeof payload.nonce === "string" ? payload.nonce : "";
    if (!tokenNonce || !timingSafeStringEqual(tokenNonce, expectedNonce)) {
      throw new GoogleOAuthTokenError("Google ID token nonce mismatch.");
    }

    const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    const emailVerified = payload.email_verified === true;
    const name = typeof payload.name === "string" ? payload.name.trim() : undefined;
    const rawPicture = typeof payload.picture === "string" ? payload.picture.trim() : "";
    const picture =
      rawPicture && rawPicture.startsWith("https://") && rawPicture.length <= 500
        ? rawPicture
        : undefined;

    if (!sub || !email) {
      throw new GoogleOAuthTokenError("Google ID token missing sub or email claim.");
    }

    return {
      sub,
      email,
      emailVerified,
      name,
      picture,
    };
  } catch (error: unknown) {
    if (error instanceof GoogleOAuthTokenError) {
      throw error;
    }
    throw new GoogleOAuthTokenError("Google ID token signature or claims verification failed.");
  }
}
