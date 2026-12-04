import {
  canTransitionArticleStatus,
  hasAnyPermission,
  hasPermission,
  isCmsStaffRole,
} from "@/lib/admin/permissions";
import type { AdminPermission, AdminRole } from "@/types/admin";
import type { ArticleWorkflowStatus } from "@/types/news";
import type { AuthenticatedUserDTO } from "./types";

export class AuthorizationError extends Error {
  readonly httpStatus = 403 as const;
  readonly code: string;
  constructor(message: string, code = "FORBIDDEN") {
    super(message);
    this.name = "AuthorizationError";
    this.code = code;
  }
}

/**
 * Authoritative server-side route permission matrix matching AdminShell UI sections.
 * Any `/admin/*` route not explicitly marked open requires a verified session and
 * at least one matching permission in `ADMIN_ROUTE_PERMISSIONS`.
 */
const ADMIN_ROUTE_PERMISSIONS: Array<{
  prefix: string;
  requiredAny: AdminPermission[];
}> = [
  { prefix: "/admin/dashboard", requiredAny: ["dashboard:view"] },
  { prefix: "/admin/ai-newsroom", requiredAny: ["newsroom:view"] },
  { prefix: "/admin/reporter-desk", requiredAny: ["news:review", "news:approve", "news:reject"] },
  { prefix: "/admin/reporters", requiredAny: ["users:manage"] },
  { prefix: "/admin/news/create", requiredAny: ["news:create"] },
  { prefix: "/admin/news", requiredAny: ["news:view"] },
  { prefix: "/admin/categories", requiredAny: ["categories:manage"] },
  { prefix: "/admin/media", requiredAny: ["media:view"] },
  { prefix: "/admin/epaper/create", requiredAny: ["epaper:manage"] },
  { prefix: "/admin/epaper", requiredAny: ["epaper:view"] },
  { prefix: "/admin/breaking-news", requiredAny: ["breaking:manage"] },
  { prefix: "/admin/users", requiredAny: ["users:manage"] },
  { prefix: "/admin/activity", requiredAny: ["activity:view"] },
  { prefix: "/admin/settings", requiredAny: ["settings:manage"] },
  { prefix: "/admin/api-manager", requiredAny: ["api_pool:manage"] },
];

export function userHasPermission(
  user: Pick<AuthenticatedUserDTO, "role" | "permissions">,
  permission: AdminPermission,
): boolean {
  // Intersection/verification against authoritative resolved server permissions + role matrix
  return user.permissions.includes(permission) && hasPermission(user.role, permission);
}

export function userHasAnyPermission(
  user: Pick<AuthenticatedUserDTO, "role" | "permissions">,
  permissions: AdminPermission[],
): boolean {
  return (
    permissions.some((p) => user.permissions.includes(p)) &&
    hasAnyPermission(user.role, permissions)
  );
}

/**
 * Checks whether an authenticated user can access a specific `/admin/*` pathname.
 */
export function canAccessAdminPath(
  user: Pick<AuthenticatedUserDTO, "role" | "permissions">,
  pathname: string,
): boolean {
  if (pathname === "/admin/login") {
    return true;
  }

  if (!isCmsStaffRole(user.role)) {
    return false;
  }

  if (pathname === "/admin") {
    return true;
  }

  for (const rule of ADMIN_ROUTE_PERMISSIONS) {
    if (pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)) {
      return userHasAnyPermission(user, rule.requiredAny);
    }
  }

  // Fallback for any other `/admin/*` path: require dashboard access minimum
  return userHasPermission(user, "dashboard:view");
}

export function requirePermission(
  user: AuthenticatedUserDTO | null,
  permission: AdminPermission,
): asserts user is AuthenticatedUserDTO {
  if (!user) {
    throw new AuthorizationError("प्रमाणीकरण आवश्यक है।", "UNAUTHENTICATED");
  }
  if (!userHasPermission(user, permission)) {
    throw new AuthorizationError(
      `आपको इस कार्य (${permission}) की अनुमति नहीं है।`,
      "FORBIDDEN",
    );
  }
}

export function assertArticleEditAccess(
  user: AuthenticatedUserDTO,
  article: { createdBy: string; status: ArticleWorkflowStatus },
): void {
  if (userHasPermission(user, "news:edit_any")) {
    return;
  }
  if (!userHasPermission(user, "news:edit_own")) {
    throw new AuthorizationError("लेख संपादन की अनुमति नहीं है।", "FORBIDDEN");
  }
  if (article.createdBy !== user.id) {
    throw new AuthorizationError(
      "आप केवल अपने द्वारा बनाए गए लेख ही संपादित कर सकते हैं।",
      "OWNERSHIP_REQUIRED",
    );
  }
  if (article.status !== "draft" && article.status !== "revision_requested") {
    throw new AuthorizationError(
      "समीक्षा या प्रकाशन के बाद लेख लॉक हो चुका है।",
      "LOCKED_WORKFLOW_STATE",
    );
  }
}

export function assertWorkflowTransitionAccess(
  user: AuthenticatedUserDTO,
  fromStatus: ArticleWorkflowStatus,
  toStatus: ArticleWorkflowStatus,
  reason?: string,
): void {
  if (!canTransitionArticleStatus(user.role, fromStatus, toStatus)) {
    throw new AuthorizationError(
      `आपकी भूमिका को ${fromStatus} से ${toStatus} स्थिति बदलने का अधिकार नहीं है।`,
      "INVALID_WORKFLOW_TRANSITION",
    );
  }
  if (
    (toStatus === "rejected" || toStatus === "revision_requested") &&
    (!reason || reason.trim().length < 5)
  ) {
    throw new AuthorizationError(
      "अस्वीकृति या संशोधन अनुरोध के लिए कारण लिखना आवश्यक है।",
      "REASON_REQUIRED",
    );
  }
}

/**
 * Privilege escalation prevention for user governance operations.
 */
export interface ManageUserHierarchyOptions {
  targetCurrentAssignedAdminId?: string | null;
  targetNextAssignedAdminId?: string | null;
}

const ADMIN_SUBORDINATE_ROLES = new Set<AdminRole>(["reporter", "end_user"]);

export function assertCanManageUserAccount(
  actor: AuthenticatedUserDTO,
  targetUserId: string,
  targetCurrentRole: AdminRole,
  targetNextRole: AdminRole,
  targetNextActive: boolean,
  hierarchy: ManageUserHierarchyOptions = {},
): void {
  requirePermission(actor, "users:manage");

  if (actor.role !== "super_admin") {
    if (
      !ADMIN_SUBORDINATE_ROLES.has(targetCurrentRole) ||
      !ADMIN_SUBORDINATE_ROLES.has(targetNextRole)
    ) {
      throw new AuthorizationError(
        "Admin केवल अधीनस्थ Reporter और End User खातों का प्रबंधन कर सकता है। Master Admin / Admin / संपादकीय भूमिकाओं में बदलाव केवल Master Admin कर सकता है।",
        "PRIVILEGE_ESCALATION_BLOCKED",
      );
    }

    if (
      hierarchy.targetCurrentAssignedAdminId &&
      hierarchy.targetCurrentAssignedAdminId !== actor.id
    ) {
      throw new AuthorizationError(
        "आप केवल अपने अधीन (assigned) Reporter और End User खातों का प्रबंधन कर सकते हैं।",
        "OUTSIDE_ADMIN_SCOPE",
      );
    }

    if (
      hierarchy.targetNextAssignedAdminId &&
      hierarchy.targetNextAssignedAdminId !== actor.id
    ) {
      throw new AuthorizationError(
        "केवल Master Admin किसी उपयोगकर्ता को किसी अन्य Admin के अधीन आवंटित कर सकता है।",
        "PRIVILEGE_ESCALATION_BLOCKED",
      );
    }
  }

  if (actor.id === targetUserId && !targetNextActive) {
    throw new AuthorizationError(
      "आप अपने स्वयं के सक्रिय खाते को निष्क्रिय नहीं कर सकते।",
      "CANNOT_DEACTIVATE_SELF",
    );
  }

  if (
    actor.id === targetUserId &&
    actor.role === "super_admin" &&
    targetNextRole !== "super_admin"
  ) {
    throw new AuthorizationError(
      "आप स्वयं की Master Admin भूमिका नहीं हटा सकते।",
      "PRIVILEGE_ESCALATION_BLOCKED",
    );
  }
}
