import { isPlausibleSessionTokenFormat } from "./tokens";

export type ProxyRouteDecision =
  | { action: "allow"; isAdminRoute: boolean }
  | { action: "redirect_login"; redirectTo: string };

export function sanitizeAdminNextPath(candidate: string | null | undefined): string {
  if (!candidate) return "/admin/dashboard";
  const trimmed = candidate.trim();
  if (
    trimmed.startsWith("/admin") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/admin/login")
  ) {
    return trimmed;
  }
  return "/admin/dashboard";
}

/**
 * Pure request gate logic used by `src/proxy.ts` and automated route-protection tests.
 * Keeps all public news, category, E-Paper, SEO, and PWA routes completely open.
 */
export function evaluateAdminRouteGate(
  pathname: string,
  search = "",
  rawSessionCookie?: string,
): ProxyRouteDecision {
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  if (!isAdminPath) {
    return { action: "allow", isAdminRoute: false };
  }

  if (pathname === "/admin/login") {
    return { action: "allow", isAdminRoute: true };
  }

  if (!isPlausibleSessionTokenFormat(rawSessionCookie)) {
    const targetNext = sanitizeAdminNextPath(`${pathname}${search}`);
    const loginUrl =
      targetNext && targetNext !== "/admin/dashboard"
        ? `/admin/login?next=${encodeURIComponent(targetNext)}`
        : "/admin/login";
    return { action: "redirect_login", redirectTo: loginUrl };
  }

  return { action: "allow", isAdminRoute: true };
}
