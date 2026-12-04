import { isCmsStaffRole } from "@/lib/admin/permissions";
import type { AdminRole } from "@/types/admin";
import { isPlausibleSessionTokenFormat } from "./tokens";
import type { AuthenticatedUserDTO } from "./types";

export type ProxyRouteDecision =
  | { action: "allow"; isAdminRoute: boolean; isPrivatePortalRoute?: boolean }
  | { action: "redirect_login"; redirectTo: string };

export function sanitizeAppNextPath(
  candidate: string | null | undefined,
  fallback = "/",
): string {
  if (!candidate) return fallback;
  const trimmed = candidate.trim();
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.startsWith("/\\") &&
    !trimmed.startsWith("/admin/login")
  ) {
    return trimmed;
  }
  return fallback;
}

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

export function resolveDefaultDashboardPath(role: AdminRole): string {
  if (role === "end_user") return "/profile";
  if (role === "reporter") return "/reporter";
  return "/admin/dashboard";
}

/**
 * Resolves the authoritative post-login URL based on verified DB role.
 * Public signups/logins from "/" route each user cleanly to their role destination.
 */
export function resolvePostLoginDestination(
  user: Pick<AuthenticatedUserDTO, "role" | "permissions">,
  requestedNext?: string | null,
): string {
  const safeNext = sanitizeAppNextPath(requestedNext, "");

  if (user.role === "end_user") {
    if (
      safeNext &&
      safeNext !== "/" &&
      !safeNext.startsWith("/admin") &&
      !safeNext.startsWith("/reporter")
    ) {
      return safeNext;
    }
    return "/profile";
  }

  if (user.role === "reporter") {
    if (safeNext.startsWith("/reporter") || safeNext === "/profile") {
      return safeNext;
    }
    return "/reporter";
  }

  if (isCmsStaffRole(user.role)) {
    if (safeNext.startsWith("/admin") || safeNext === "/profile") {
      return safeNext;
    }
    return "/admin/dashboard";
  }

  return "/profile";
}

/**
 * Pure request gate logic used by `src/proxy.ts` and automated route-protection tests.
 * Protects `/admin/*`, `/reporter/*`, and `/profile` while keeping all public news/E-Paper/SEO/PWA routes open.
 */
export function evaluateAdminRouteGate(
  pathname: string,
  search = "",
  rawSessionCookie?: string,
): ProxyRouteDecision {
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  const isReporterPath = pathname === "/reporter" || pathname.startsWith("/reporter/");
  const isProfilePath = pathname === "/profile" || pathname.startsWith("/profile/");
  const isPrivatePortalRoute = isAdminPath || isReporterPath || isProfilePath;

  if (!isPrivatePortalRoute) {
    return { action: "allow", isAdminRoute: false, isPrivatePortalRoute: false };
  }

  if (pathname === "/admin/login") {
    return { action: "allow", isAdminRoute: true, isPrivatePortalRoute: true };
  }

  if (!isPlausibleSessionTokenFormat(rawSessionCookie)) {
    const rawTarget = `${pathname}${search}`;
    const targetNext = isAdminPath
      ? sanitizeAdminNextPath(rawTarget)
      : sanitizeAppNextPath(rawTarget, pathname);

    if (isProfilePath) {
      return {
        action: "redirect_login",
        redirectTo: `/api/auth/google?next=${encodeURIComponent(targetNext)}`,
      };
    }

    const loginUrl =
      targetNext && targetNext !== "/admin/dashboard"
        ? `/admin/login?next=${encodeURIComponent(targetNext)}`
        : "/admin/login";
    return { action: "redirect_login", redirectTo: loginUrl };
  }

  return { action: "allow", isAdminRoute: isAdminPath, isPrivatePortalRoute: true };
}
