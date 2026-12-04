import { ALL_SYSTEM_ROLES, ROLE_METADATA } from "@/lib/admin/permissions";
import { assertCanManageUserAccount, requirePermission } from "@/lib/auth/rbac";
import {
  computeUserDirectorySummary,
  resolveProductionUserManagementRepository,
  toAdminUserDTO,
  type AssignableAdminOption,
  type ManagedUserRecord,
  type UserManagementRepository,
} from "@/lib/auth/users-repository";
import { isValidUuid } from "@/lib/validation/cms";
import type { AdminRole } from "@/types/admin";
import {
  assertCsrfOrigin,
  parseJsonBody,
  requireAuthenticatedCmsActor,
  type CmsApiDeps,
} from "../context";
import { ApiDomainError, apiOk, handleApiFailure } from "../response";

export interface UsersApiDeps extends CmsApiDeps {
  getUsersRepo?: () => UserManagementRepository;
}

function getUsersRepository(deps: UsersApiDeps): UserManagementRepository {
  return deps.getUsersRepo
    ? deps.getUsersRepo()
    : resolveProductionUserManagementRepository();
}

function isValidRole(value: unknown): value is AdminRole {
  return (
    typeof value === "string" &&
    (ALL_SYSTEM_ROLES as readonly string[]).includes(value)
  );
}

function isValidEmail(email: string): boolean {
  return (
    email.length > 3 &&
    email.length <= 191 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

async function resolveValidatedAssignedAdminId(
  repo: UserManagementRepository,
  actorId: string,
  actorRole: AdminRole,
  requestedAdminId: unknown,
  roleToAssign: AdminRole,
): Promise<string | null> {
  if (actorRole !== "super_admin") {
    // Non-Master Admin (i.e. Admin) always owns the subordinate users they assign/manage
    if (
      typeof requestedAdminId === "string" &&
      requestedAdminId.trim() &&
      requestedAdminId.trim() !== actorId
    ) {
      throw new ApiDomainError(
        403,
        "PRIVILEGE_ESCALATION_BLOCKED",
        "केवल Master Admin किसी उपयोगकर्ता को अन्य Admin के अधीन आवंटित कर सकता है।",
      );
    }
    return actorId;
  }

  // Super Admin can optionally bind a Reporter / End User / Staff member to a supervising Admin
  if (requestedAdminId === undefined || requestedAdminId === null || requestedAdminId === "") {
    return null;
  }
  if (!isValidUuid(requestedAdminId)) {
    throw new ApiDomainError(422, "VALIDATION_ERROR", "अमान्य Admin संदर्भ ID।");
  }
  const targetAdmin = await repo.findUserById(requestedAdminId.trim());
  if (
    !targetAdmin ||
    !targetAdmin.isActive ||
    (targetAdmin.role !== "administrator" && targetAdmin.role !== "super_admin")
  ) {
    throw new ApiDomainError(
      422,
      "INVALID_ASSIGNED_ADMIN",
      "चयनित पर्यवेक्षक सक्रिय Admin या Master Admin नहीं है।",
    );
  }
  if (roleToAssign === "super_admin" || roleToAssign === "administrator") {
    return null;
  }
  return targetAdmin.id;
}

export async function handleUsersGet(request: Request, deps: UsersApiDeps = {}) {
  try {
    const { user } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "users:manage");

    const repo = getUsersRepository(deps);
    const allRecords = await repo.listUsers();

    // Enforce server-side hierarchy scoping on list visibility
    const scopedRecords: ManagedUserRecord[] =
      user.role === "super_admin"
        ? allRecords
        : allRecords.filter(
            (r) =>
              (r.role === "reporter" || r.role === "end_user") &&
              r.assignedAdminId === user.id,
          );

    const url = new URL(request.url);
    const q = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
    const roleFilter = url.searchParams.get("role")?.trim() ?? "";
    const statusFilter = url.searchParams.get("status")?.trim() ?? "";
    const adminFilter = url.searchParams.get("assignedAdminId")?.trim() ?? "";

    const filtered = scopedRecords.filter((r) => {
      if (
        q &&
        !r.name.toLowerCase().includes(q) &&
        !r.email.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (roleFilter && roleFilter !== "all" && r.role !== roleFilter) {
        return false;
      }
      if (statusFilter === "active" && !r.isActive) return false;
      if (statusFilter === "inactive" && r.isActive) return false;
      if (adminFilter && adminFilter !== "all") {
        if (adminFilter === "unassigned" && r.assignedAdminId !== null) return false;
        if (adminFilter !== "unassigned" && r.assignedAdminId !== adminFilter) return false;
      }
      return true;
    });

    const assignableAdmins: AssignableAdminOption[] =
      user.role === "super_admin"
        ? allRecords
            .filter(
              (r) =>
                r.isActive &&
                (r.role === "administrator" || r.role === "super_admin"),
            )
            .map((r) => ({
              id: r.id,
              name: r.name,
              email: r.email,
              role: r.role,
            }))
        : [
            {
              id: user.id,
              name: user.name,
              email: user.email,
              role: user.role,
            },
          ];

    return apiOk({
      users: filtered.map(toAdminUserDTO),
      summary: computeUserDirectorySummary(scopedRecords),
      assignableAdmins,
    });
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleUsersPost(request: Request, deps: UsersApiDeps = {}) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "users:manage");

    const body = await parseJsonBody(request);
    if (typeof body !== "object" || body === null) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", "अमान्य उपयोगकर्ता डेटा।");
    }
    const b = body as Record<string, unknown>;

    const name = typeof b.name === "string" ? b.name.trim() : "";
    const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
    const roleRaw = b.role;
    const designation =
      typeof b.designation === "string" && b.designation.trim()
        ? b.designation.trim()
        : null;

    if (name.length < 2 || name.length > 120) {
      throw new ApiDomainError(
        422,
        "VALIDATION_ERROR",
        "उपयोगकर्ता नाम कम से कम 2 अक्षरों का होना चाहिए।",
      );
    }
    if (!isValidEmail(email)) {
      throw new ApiDomainError(
        422,
        "VALIDATION_ERROR",
        "कृपया मान्य Google ईमेल पता दर्ज करें।",
      );
    }
    if (!isValidRole(roleRaw)) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", "अमान्य भूमिका (Role) चयन।");
    }

    // Check hierarchy permissions BEFORE DB mutation
    const resolvedAssignedAdminId = await resolveValidatedAssignedAdminId(
      getUsersRepository(deps),
      user.id,
      user.role,
      b.assignedAdminId,
      roleRaw,
    );

    assertCanManageUserAccount(user, "new-user-creation", roleRaw, roleRaw, true, {
      targetCurrentAssignedAdminId: resolvedAssignedAdminId,
      targetNextAssignedAdminId: resolvedAssignedAdminId,
    });

    const repo = getUsersRepository(deps);
    const existing = await repo.findUserByEmail(email);
    if (existing) {
      throw new ApiDomainError(
        409,
        "DUPLICATE_EMAIL",
        "इस Google ईमेल के लिए खाता पहले से मौजूद है — भूमिका बदलने के लिए सूची से संपादित करें।",
      );
    }

    const created = await repo.createUser({
      name,
      email,
      role: roleRaw,
      assignedAdminId: resolvedAssignedAdminId,
      designation: designation ?? ROLE_METADATA[roleRaw].hindiLabel,
      isActive: true,
    });

    await repo.writeAuditLog({
      actor,
      action: "user.created",
      entityType: "user",
      entityId: created.id,
      entityLabel: created.email,
      status: "success",
      details: `Assigned role '${created.role}'${created.assignedAdminId ? ` under Admin ${created.assignedAdminId}` : ""}`,
    });

    return apiOk(toAdminUserDTO(created), 201);
  } catch (error) {
    return handleApiFailure(error);
  }
}

export async function handleUserItemPatch(
  request: Request,
  targetUserId: string,
  deps: UsersApiDeps = {},
) {
  try {
    assertCsrfOrigin(request);
    const { user, actor } = await requireAuthenticatedCmsActor(request, deps);
    requirePermission(user, "users:manage");

    const repo = getUsersRepository(deps);
    const existing = await repo.findUserById(targetUserId);
    if (!existing) {
      throw new ApiDomainError(404, "NOT_FOUND", "उपयोगकर्ता खाता नहीं मिला।");
    }

    const body = await parseJsonBody(request);
    if (typeof body !== "object" || body === null) {
      throw new ApiDomainError(422, "VALIDATION_ERROR", "अमान्य अपडेट डेटा।");
    }
    const b = body as Record<string, unknown>;

    const nextName =
      typeof b.name === "string" && b.name.trim()
        ? b.name.trim().slice(0, 120)
        : existing.name;
    const nextRole: AdminRole =
      b.role !== undefined
        ? isValidRole(b.role)
          ? b.role
          : (() => {
              throw new ApiDomainError(422, "VALIDATION_ERROR", "अमान्य भूमिका (Role)।");
            })()
        : existing.role;
    const nextIsActive =
      typeof b.isActive === "boolean"
        ? b.isActive
        : b.status === "active"
          ? true
          : b.status === "inactive"
            ? false
            : existing.isActive;
    const nextDesignation =
      b.designation !== undefined
        ? typeof b.designation === "string" && b.designation.trim()
          ? b.designation.trim().slice(0, 120)
          : null
        : existing.designation;

    const requestedAdminInput =
      "assignedAdminId" in b ? b.assignedAdminId : existing.assignedAdminId;
    const nextAssignedAdminId = await resolveValidatedAssignedAdminId(
      repo,
      user.id,
      user.role,
      requestedAdminInput,
      nextRole,
    );

    // Server-side hierarchy + escalation check
    assertCanManageUserAccount(
      user,
      existing.id,
      existing.role,
      nextRole,
      nextIsActive,
      {
        targetCurrentAssignedAdminId: existing.assignedAdminId,
        targetNextAssignedAdminId: nextAssignedAdminId,
      },
    );

    // Prevent removing/suspending the last active Master Admin
    const losingSuperAdmin =
      existing.role === "super_admin" &&
      (nextRole !== "super_admin" || !nextIsActive);
    if (losingSuperAdmin) {
      const activeCount = await repo.countActiveSuperAdmins();
      if (activeCount <= 1) {
        throw new ApiDomainError(
          409,
          "LAST_SUPER_ADMIN",
          "सिस्टम में कम से कम एक सक्रिय Master Admin आवश्यक है।",
        );
      }
    }

    const updated = await repo.updateUser(existing.id, {
      name: nextName,
      role: nextRole,
      assignedAdminId: nextAssignedAdminId,
      designation: nextDesignation,
      isActive: nextIsActive,
    });

    const roleChanged = existing.role !== updated.role;
    const statusChanged = existing.isActive !== updated.isActive;
    const adminChanged = existing.assignedAdminId !== updated.assignedAdminId;

    // Immediately invalidate sessions on role change, suspension, or Admin reassignment
    if (roleChanged || !updated.isActive || adminChanged) {
      await repo.revokeAllUserSessions(existing.id, new Date());
    }

    const action = statusChanged
      ? updated.isActive
        ? "user.reactivated"
        : "user.suspended"
      : roleChanged
        ? "user.role_changed"
        : adminChanged
          ? "user.admin_reassigned"
          : "user.updated";

    await repo.writeAuditLog({
      actor,
      action,
      entityType: "user",
      entityId: updated.id,
      entityLabel: updated.email,
      status: !updated.isActive ? "warning" : "success",
      details: `role: ${existing.role} -> ${updated.role}; active: ${existing.isActive} -> ${updated.isActive}${adminChanged ? `; admin: ${updated.assignedAdminId ?? "none"}` : ""}`,
    });

    return apiOk(toAdminUserDTO(updated));
  } catch (error) {
    return handleApiFailure(error);
  }
}
