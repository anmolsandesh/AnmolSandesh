import crypto from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "@/db/client";
import { getDatabaseRuntimeConfig } from "@/db/config";
import { activityLogs, roles, sessions, users } from "@/db/schema";
import { ALL_SYSTEM_ROLES } from "@/lib/admin/permissions";
import { stableUuid } from "@/db/utils";
import type { AdminRole, AdminUser } from "@/types/admin";
import type { AuditEntryInput } from "@/lib/repositories/cms-backend";
import { AuthConfigurationError, type AuthUserRecord } from "./repository";

export interface ManagedUserRecord {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  isActive: boolean;
  designation: string | null;
  assignedAdminId: string | null;
  assignedAdminName: string | null;
  avatarUrl: string | null;
  googleSub: string | null;
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface UserDirectorySummary {
  totalUsers: number;
  activeAdmins: number;
  activeReporters: number;
  activeEndUsers: number;
  suspendedUsers: number;
}

export interface AssignableAdminOption {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
}

export interface CreateManagedUserInput {
  name: string;
  email: string;
  role: AdminRole;
  assignedAdminId: string | null;
  designation: string | null;
  isActive: boolean;
}

export interface UpdateManagedUserInput {
  name?: string;
  role?: AdminRole;
  assignedAdminId?: string | null;
  designation?: string | null;
  isActive?: boolean;
}

export interface UserManagementRepository {
  listUsers(): Promise<ManagedUserRecord[]>;
  findUserById(id: string): Promise<ManagedUserRecord | null>;
  findUserByEmail(email: string): Promise<ManagedUserRecord | null>;
  countActiveSuperAdmins(): Promise<number>;
  createUser(input: CreateManagedUserInput): Promise<ManagedUserRecord>;
  updateUser(id: string, input: UpdateManagedUserInput): Promise<ManagedUserRecord>;
  revokeAllUserSessions(userId: string, revokedAt: Date): Promise<void>;
  writeAuditLog(entry: AuditEntryInput): Promise<void>;
}

function normalizeRoleSlug(slug: string | undefined): AdminRole {
  if (slug && (ALL_SYSTEM_ROLES as readonly string[]).includes(slug)) {
    return slug as AdminRole;
  }
  return "end_user";
}

function formatHindiDateShort(date: Date | null | undefined): string {
  if (!date) return "अभी लॉगिन नहीं हुआ";
  try {
    return new Intl.DateTimeFormat("hi-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function toAdminUserDTO(record: ManagedUserRecord): AdminUser {
  return {
    id: record.id,
    name: record.name,
    email: record.email,
    role: record.role,
    status: record.isActive ? "active" : "inactive",
    department: record.designation ?? "संपादकीय डेस्क",
    assignedAdminId: record.assignedAdminId,
    assignedAdminName: record.assignedAdminName,
    avatarUrl: record.avatarUrl,
    googleLinked: Boolean(record.googleSub),
    emailVerifiedAt: record.emailVerifiedAt ? record.emailVerifiedAt.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
    lastLoginAt: record.lastLoginAt ? record.lastLoginAt.toISOString() : null,
    lastActiveLabel: record.lastLoginAt
      ? formatHindiDateShort(record.lastLoginAt)
      : "Google लॉगिन प्रतीक्षारत",
    isDemo: false,
  };
}

export function computeUserDirectorySummary(
  records: ManagedUserRecord[],
): UserDirectorySummary {
  let activeAdmins = 0;
  let activeReporters = 0;
  let activeEndUsers = 0;
  let suspendedUsers = 0;

  for (const r of records) {
    if (!r.isActive) {
      suspendedUsers += 1;
      continue;
    }
    if (r.role === "administrator" || r.role === "super_admin") {
      activeAdmins += 1;
    } else if (r.role === "reporter") {
      activeReporters += 1;
    } else if (r.role === "end_user") {
      activeEndUsers += 1;
    }
  }

  return {
    totalUsers: records.length,
    activeAdmins,
    activeReporters,
    activeEndUsers,
    suspendedUsers,
  };
}

export function createDrizzleUserManagementRepository(
  db: AppDatabase,
): UserManagementRepository {
  async function loadAllActiveRows(): Promise<ManagedUserRecord[]> {
    const [userRows, roleRows] = await Promise.all([
      db
        .select()
        .from(users)
        .where(isNull(users.deletedAt))
        .orderBy(desc(users.createdAt)),
      db.select().from(roles),
    ]);

    const roleSlugById = new Map(roleRows.map((r) => [r.id, normalizeRoleSlug(r.slug)]));
    const nameById = new Map(userRows.map((u) => [u.id, u.name]));

    return userRows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      role: roleSlugById.get(row.primaryRoleId) ?? "end_user",
      isActive: row.isActive,
      designation: row.designation ?? null,
      assignedAdminId: row.assignedAdminId ?? null,
      assignedAdminName: row.assignedAdminId ? (nameById.get(row.assignedAdminId) ?? null) : null,
      avatarUrl: row.avatarUrl ?? null,
      googleSub: row.googleSub ?? null,
      emailVerifiedAt: row.emailVerifiedAt ?? null,
      lastLoginAt: row.lastLoginAt ?? null,
      createdAt: row.createdAt,
    }));
  }

  async function resolveRoleId(roleSlug: AdminRole): Promise<string> {
    const [roleRow] = await db
      .select()
      .from(roles)
      .where(eq(roles.slug, roleSlug))
      .limit(1);
    if (roleRow) return roleRow.id;

    // Auto-seed end_user role row deterministically if missing during transitional rollouts
    if (roleSlug === "end_user") {
      const id = stableUuid("role:end_user");
      await db
        .insert(roles)
        .values({
          id,
          slug: "end_user",
          labelHi: "सामान्य उपयोगकर्ता (End User)",
          labelEn: "End User",
          description: "सामान्य Google पंजीकृत पाठक खाता (प्रोफ़ाइल मात्र; कोई CMS या संपादकीय अनुमति नहीं)।",
          hierarchyRank: 10,
          isSystem: true,
        })
        .onDuplicateKeyUpdate({ set: { slug: sql`VALUES(slug)` } });
      return id;
    }

    throw new AuthConfigurationError(`Role '${roleSlug}' is not seeded in roles table.`);
  }

  return {
    async listUsers() {
      return loadAllActiveRows();
    },

    async findUserById(id) {
      const all = await loadAllActiveRows();
      return all.find((u) => u.id === id) ?? null;
    },

    async findUserByEmail(email) {
      const normalized = email.trim().toLowerCase();
      const [row] = await db
        .select()
        .from(users)
        .where(eq(users.email, normalized))
        .limit(1);
      if (!row || row.deletedAt) return null;

      const all = await loadAllActiveRows();
      return all.find((u) => u.id === row.id) ?? null;
    },

    async countActiveSuperAdmins() {
      const all = await loadAllActiveRows();
      return all.filter((u) => u.role === "super_admin" && u.isActive).length;
    },

    async createUser(input) {
      const roleId = await resolveRoleId(input.role);
      const id = crypto.randomUUID();
      await db.insert(users).values({
        id,
        name: input.name.trim().slice(0, 120),
        email: input.email.trim().toLowerCase(),
        passwordHash: "!OAUTH_NO_PASSWORD!",
        primaryRoleId: roleId,
        assignedAdminId: input.assignedAdminId,
        designation: input.designation ? input.designation.trim().slice(0, 120) : null,
        isActive: input.isActive,
        failedLoginAttempts: 0,
      });

      const created = await this.findUserById(id);
      if (!created) {
        throw new Error("Created user could not be reloaded.");
      }
      return created;
    },

    async updateUser(id, input) {
      const patch: Partial<typeof users.$inferInsert> = {};
      if (typeof input.name === "string") {
        patch.name = input.name.trim().slice(0, 120);
      }
      if (input.role !== undefined) {
        patch.primaryRoleId = await resolveRoleId(input.role);
      }
      if (input.assignedAdminId !== undefined) {
        patch.assignedAdminId = input.assignedAdminId;
      }
      if (input.designation !== undefined) {
        patch.designation = input.designation ? input.designation.trim().slice(0, 120) : null;
      }
      if (typeof input.isActive === "boolean") {
        patch.isActive = input.isActive;
      }

      if (Object.keys(patch).length > 0) {
        await db.update(users).set(patch).where(eq(users.id, id));
      }

      const updated = await this.findUserById(id);
      if (!updated) {
        throw new Error("Updated user could not be reloaded.");
      }
      return updated;
    },

    async revokeAllUserSessions(userId, revokedAt) {
      await db
        .update(sessions)
        .set({ revokedAt })
        .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
    },

    async writeAuditLog(entry) {
      await db.insert(activityLogs).values({
        id: crypto.randomUUID(),
        actorUserId: entry.actor.userId,
        actorName: entry.actor.name.slice(0, 120),
        actorRoleSlug: entry.actor.role,
        action: entry.action.slice(0, 120),
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        entityLabel: entry.entityLabel.slice(0, 255),
        status: entry.status,
        details: entry.details ? entry.details.slice(0, 500) : null,
        ipAddress: entry.actor.ipAddress ? entry.actor.ipAddress.slice(0, 45) : null,
        userAgent: entry.actor.userAgent ? entry.actor.userAgent.slice(0, 255) : null,
        createdAt: sql`CURRENT_TIMESTAMP(3)`,
      });
    },
  };
}

export function resolveProductionUserManagementRepository(): UserManagementRepository {
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    throw new AuthConfigurationError(
      "Database authentication is not active (DATA_SOURCE_MODE is not set to 'mysql').",
    );
  }
  const db = getDb();
  if (!db) {
    throw new AuthConfigurationError("MySQL database pool is unavailable.");
  }
  return createDrizzleUserManagementRepository(db);
}

/**
 * In-memory user management adapter wired to an `AuthUserRecord[]` array or auth store
 * for deterministic unit/integration tests without a live MySQL instance.
 */
export function createInMemoryUserManagementRepository(
  records: AuthUserRecord[],
  options?: {
    onRevokeSessions?: (userId: string, revokedAt: Date) => Promise<void>;
    onAudit?: (entry: AuditEntryInput) => Promise<void>;
  },
): UserManagementRepository {
  const createdAtMap = new Map<string, Date>();
  for (const r of records) {
    createdAtMap.set(r.id, new Date());
  }

  function toManaged(u: AuthUserRecord): ManagedUserRecord {
    const admin = u.assignedAdminId
      ? records.find((cand) => cand.id === u.assignedAdminId && !cand.deletedAt)
      : undefined;
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      isActive: u.isActive,
      designation: u.designation,
      assignedAdminId: u.assignedAdminId ?? null,
      assignedAdminName: admin?.name ?? null,
      avatarUrl: u.avatarUrl ?? null,
      googleSub: u.googleSub ?? null,
      emailVerifiedAt: u.emailVerifiedAt ?? null,
      lastLoginAt: u.lastLoginAt,
      createdAt: createdAtMap.get(u.id) ?? new Date(),
    };
  }

  return {
    async listUsers() {
      return records.filter((r) => !r.deletedAt).map(toManaged);
    },
    async findUserById(id) {
      const row = records.find((r) => r.id === id && !r.deletedAt);
      return row ? toManaged(row) : null;
    },
    async findUserByEmail(email) {
      const target = email.trim().toLowerCase();
      const row = records.find((r) => !r.deletedAt && r.email.toLowerCase() === target);
      return row ? toManaged(row) : null;
    },
    async countActiveSuperAdmins() {
      return records.filter((r) => !r.deletedAt && r.isActive && r.role === "super_admin").length;
    },
    async createUser(input) {
      const id = crypto.randomUUID();
      const now = new Date();
      const rec: AuthUserRecord = {
        id,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        passwordHash: "!OAUTH_NO_PASSWORD!",
        googleSub: null,
        emailVerifiedAt: null,
        avatarUrl: null,
        assignedAdminId: input.assignedAdminId,
        assignedAdminName: null,
        designation: input.designation,
        role: input.role,
        permissions: [],
        isActive: input.isActive,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        deletedAt: null,
      };
      records.push(rec);
      createdAtMap.set(id, now);
      return toManaged(rec);
    },
    async updateUser(id, input) {
      const target = records.find((r) => r.id === id && !r.deletedAt);
      if (!target) throw new Error("User not found");
      if (typeof input.name === "string") target.name = input.name.trim();
      if (input.role !== undefined) target.role = input.role;
      if (input.assignedAdminId !== undefined) target.assignedAdminId = input.assignedAdminId;
      if (input.designation !== undefined) target.designation = input.designation;
      if (typeof input.isActive === "boolean") target.isActive = input.isActive;
      return toManaged(target);
    },
    async revokeAllUserSessions(userId, revokedAt) {
      if (options?.onRevokeSessions) {
        await options.onRevokeSessions(userId, revokedAt);
      }
    },
    async writeAuditLog(entry: AuditEntryInput) {
      if (options?.onAudit) {
        await options.onAudit(entry);
      }
    },
  };
}
