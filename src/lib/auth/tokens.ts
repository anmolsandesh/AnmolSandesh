import crypto from "node:crypto";

/**
 * Generates an opaque, cryptographically random 256-bit session token.
 * Sent strictly via HTTP-only cookies and NEVER stored unhashed in the database.
 */
export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

/**
 * Computes the SHA-256 hex digest persisted in `sessions.token_hash`.
 */
export function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

/**
 * Cheap syntactic filter before database session lookup.
 */
export function isPlausibleSessionTokenFormat(
  rawToken: string | undefined,
): rawToken is string {
  if (!rawToken) return false;
  return /^[A-Za-z0-9_-]{32,128}$/.test(rawToken);
}
