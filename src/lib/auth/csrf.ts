export interface OriginCheckResult {
  ok: boolean;
  code?: "CSRF_ORIGIN_MISMATCH" | "INVALID_CONTENT_TYPE";
}

function getAllowedOrigins(request: Request): Set<string> {
  const allowed = new Set<string>();

  const configuredOrigin = process.env.APP_ORIGIN?.trim();
  if (configuredOrigin) {
    try {
      allowed.add(new URL(configuredOrigin).origin);
    } catch {
      // Ignore malformed env origin
    }
  }

  try {
    const reqUrl = new URL(request.url);
    allowed.add(reqUrl.origin);
  } catch {
    // Ignore malformed request URL
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
  const host = (forwardedHost || request.headers.get("host"))?.trim();
  if (host) {
    const proto =
      request.headers.get("x-forwarded-proto")?.trim() ||
      (process.env.NODE_ENV === "production" ? "https" : "http");
    allowed.add(`${proto}://${host}`);
  }

  return allowed;
}

/**
 * Validates same-origin CSRF guarantees (`Origin` / `Referer` and JSON content-type)
 * for state-changing authentication API endpoints.
 */
export function validateAuthMutationRequest(request: Request): OriginCheckResult {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    return { ok: false, code: "INVALID_CONTENT_TYPE" };
  }

  const originHeader = request.headers.get("origin")?.trim();
  const refererHeader = request.headers.get("referer")?.trim();
  const allowedOrigins = getAllowedOrigins(request);

  let candidateOrigin: string | null = null;
  if (originHeader) {
    try {
      candidateOrigin = new URL(originHeader).origin;
    } catch {
      return { ok: false, code: "CSRF_ORIGIN_MISMATCH" };
    }
  } else if (refererHeader) {
    try {
      candidateOrigin = new URL(refererHeader).origin;
    } catch {
      return { ok: false, code: "CSRF_ORIGIN_MISMATCH" };
    }
  }

  if (!candidateOrigin || !allowedOrigins.has(candidateOrigin)) {
    return { ok: false, code: "CSRF_ORIGIN_MISMATCH" };
  }

  return { ok: true };
}
