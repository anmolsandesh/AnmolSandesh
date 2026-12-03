import crypto from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb, type AppDatabase } from "@/db/client";
import { getDatabaseRuntimeConfig } from "@/db/config";
import {
  activityLogs,
  permissions,
  rolePermissions,
  roles,
  sessions,
  userRoles,
  users,
} from "@/db/schema";
import { ALL_ADMIN_ROLES, ROLE_METADATA, ROLE_PERMISSIONS } from "@/lib/admin/permissions";
import type { AdminPermission, AdminRole } from "@/types/admin";
import type { AuthenticatedUserDTO } from "./types";

export interface AuthUserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  googleSub?: string | null;
  emailVerifiedAt?: Date | null;
  designation: string | null;
  role: AdminRole;
  permissions: AdminPermission[];
  isActive: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  deletedAt: Date | null;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  lastSeenAt: Date;
  createdAt: Date;
}

export interface SessionWithUserRecord {
  session: SessionRecord;
  user: AuthUserRecord;
}

export interface CreateSessionInput {
  userId: string;
  tokenHash: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: Date;
}

export interface AuthAuditLogInput {
  actorUserId: string | null;
  actorName: string;
  actorRoleSlug: string;
  action: string;
  entityId?: string | null;
  entityLabel: string;
  status: "success" | "warning" | "info";
  details?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  findUserById(userId: string): Promise<AuthUserRecord | null>;
  linkGoogleIdentity(
    userId: string,
    googleSub: string,
    verifiedAt: Date,
  ): Promise<void>;
  incrementFailedLogin(
    userId: string,
    attempts: number,
    lockedUntil: Date | null,
  ): Promise<void>;
  resetLoginFailuresAndMarkLogin(userId: string, loginAt: Date): Promise<void>;
  createSession(input: CreateSessionInput): Promise<SessionRecord>;
  findSessionWithUserByTokenHash(tokenHash: string): Promise<SessionWithUserRecord | null>;
  updateSessionExpiry(sessionId: string, expiresAt: Date, lastSeenAt: Date): Promise<void>;
  revokeSessionById(sessionId: string, revokedAt: Date): Promise<void>;
  revokeAllUserSessions(userId: string, revokedAt: Date): Promise<void>;
  writeAuditLog(input: AuthAuditLogInput): Promise<void>;
}

function isValidAdminRole(slug: string): slug is AdminRole {
  return (ALL_ADMIN_ROLES as readonly string[]).includes(slug);
}

function isValidPermission(code: string): code is AdminPermission {
  return Object.values(ROLE_PERMISSIONS)
    .flat()
    .includes(code as AdminPermission);
}

export function toAuthenticatedUserDTO(record: AuthUserRecord): AuthenticatedUserDTO {
  const meta = ROLE_METADATA[record.role];
  return {
    id: record.id,
    name: record.name,
    email: record.email,
    designation: record.designation,
    role: record.role,
    roleLabel: meta.label,
    roleHindiLabel: meta.hindiLabel,
    permissions: record.permissions,
    lastLoginAt: record.lastLoginAt ? record.lastLoginAt.toISOString() : null,
  };
}

export class AuthConfigurationError extends Error {
  readonly code = "AUTH_STORAGE_UNAVAILABLE" as const;
  constructor(message: string) {
    super(message);
    this.name = "AuthConfigurationError";
  }
}

export function createDrizzleAuthRepository(db: AppDatabase): AuthRepository {
  async function hydrateUser(
    row: typeof users.$inferSelect | undefined,
  ): Promise<AuthUserRecord | null> {
    if (!row || row.deletedAt) return null;

    const [primaryRoleRow] = await db
      .select()
      .from(roles)
      .where(eq(roles.id, row.primaryRoleId))
      .limit(1);

    const roleSlug: AdminRole =
      primaryRoleRow && isValidAdminRole(primaryRoleRow.slug)
        ? primaryRoleRow.slug
        : "content_writer";

    const extraRoles = await db
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(eq(userRoles.userId, row.id));

    const allRoleIds = Array.from(
      new Set([row.primaryRoleId, ...extraRoles.map((r) => r.roleId)]),
    );

    const dbPerms =
      allRoleIds.length > 0
        ? await db
            .select({ code: permissions.code })
            .from(rolePermissions)
            .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
            .where(inArray(rolePermissions.roleId, allRoleIds))
        : [];

    const permSet = new Set<AdminPermission>();
    for (const p of dbPerms) {
      if (isValidPermission(p.code)) {
        permSet.add(p.code);
      }
    }

    // Fallback to static matrix for the verified DB role if role_permissions has not been seeded yet
    if (permSet.size === 0) {
      for (const fallbackPerm of ROLE_PERMISSIONS[roleSlug]) {
        permSet.add(fallbackPerm);
      }
    }

    return {
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.passwordHash,
      googleSub: row.googleSub ?? null,
      emailVerifiedAt: row.emailVerifiedAt ?? null,
      designation: row.designation,
      role: roleSlug,
      permissions: Array.from(permSet),
      isActive: row.isActive,
      failedLoginAttempts: row.failedLoginAttempts,
      lockedUntil: row.lockedUntil,
      lastLoginAt: row.lastLoginAt,
      deletedAt: row.deletedAt,
    };
  }

  return {
    async findUserByEmail(email: string): Promise<AuthUserRecord | null> {
      const normalized = email.trim().toLowerCase();
      const [row] = await db
        .select()
        .from(users)
        .where(and(eq(users.email, normalized), isNull(users.deletedAt)))
        .limit(1);
      return hydrateUser(row);
    },

    async findUserById(userId: string): Promise<AuthUserRecord | null> {
      const [row] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, userId), isNull(users.deletedAt)))
        .limit(1);
      return hydrateUser(row);
    },

    async linkGoogleIdentity(
      userId: string,
      googleSub: string,
      verifiedAt: Date,
    ): Promise<void> {
      await db
        .update(users)
        .set({
          googleSub,
          emailVerifiedAt: verifiedAt,
        })
        .where(and(eq(users.id, userId), isNull(users.googleSub)));
    },

    async incrementFailedLogin(
      userId: string,
      attempts: number,
      lockedUntil: Date | null,
    ): Promise<void> {
      await db
        .update(users)
        .set({
          failedLoginAttempts: attempts,
          lockedUntil,
        })
        .where(eq(users.id, userId));
    },

    async resetLoginFailuresAndMarkLogin(userId: string, loginAt: Date): Promise<void> {
      await db
        .update(users)
        .set({
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: loginAt,
        })
        .where(eq(users.id, userId));
    },

    async createSession(input: CreateSessionInput): Promise<SessionRecord> {
      const id = crypto.randomUUID();
      const now = new Date();
      await db.insert(sessions).values({
        id,
        userId: input.userId,
        tokenHash: input.tokenHash,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent ? input.userAgent.slice(0, 512) : null,
        expiresAt: input.expiresAt,
        lastSeenAt: now,
        createdAt: now,
      });
      return {
        id,
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        revokedAt: null,
        lastSeenAt: now,
        createdAt: now,
      };
    },

    async findSessionWithUserByTokenHash(
      tokenHash: string,
    ): Promise<SessionWithUserRecord | null> {
      const [row] = await db
        .select()
        .from(sessions)
        .where(eq(sessions.tokenHash, tokenHash))
        .limit(1);

      if (!row) return null;
      const user = await this.findUserById(row.userId);
      if (!user) return null;

      return {
        session: {
          id: row.id,
          userId: row.userId,
          tokenHash: row.tokenHash,
          expiresAt: row.expiresAt,
          revokedAt: row.revokedAt,
          lastSeenAt: row.lastSeenAt,
          createdAt: row.createdAt,
        },
        user,
      };
    },

    async updateSessionExpiry(
      sessionId: string,
      expiresAt: Date,
      lastSeenAt: Date,
    ): Promise<void> {
      await db
        .update(sessions)
        .set({ expiresAt, lastSeenAt })
        .where(eq(sessions.id, sessionId));
    },

    async revokeSessionById(sessionId: string, revokedAt: Date): Promise<void> {
      await db
        .update(sessions)
        .set({ revokedAt })
        .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
    },

    async revokeAllUserSessions(userId: string, revokedAt: Date): Promise<void> {
      await db
        .update(sessions)
        .set({ revokedAt })
        .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
    },

    async writeAuditLog(input: AuthAuditLogInput): Promise<void> {
      await db.insert(activityLogs).values({
        id: crypto.randomUUID(),
        actorUserId: input.actorUserId,
        actorName: input.actorName.slice(0, 120),
        actorRoleSlug: input.actorRoleSlug.slice(0, 40),
        action: input.action.slice(0, 120),
        entityType: "auth",
        entityId: input.entityId ?? null,
        entityLabel: input.entityLabel.slice(0, 255),
        status: input.status,
        details: input.details ? input.details.slice(0, 500) : null,
        ipAddress: input.ipAddress ? input.ipAddress.slice(0, 45) : null,
        userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
        createdAt: sql`CURRENT_TIMESTAMP(3)`,
      });
    },
  };
}

/**
 * Isolated in-memory AuthRepository strictly for unit tests or explicit non-production
 * isolated verification. Contains ZERO hardcoded admin users or default credentials.
 */
export function createInMemoryTestAuthRepository(
  initialUsers: AuthUserRecord[] = [],
): AuthRepository & {
  getSessionsSnapshot: () => SessionRecord[];
  getAuditLogsSnapshot: () => AuthAuditLogInput[];
} {
  const userStore = new Map<string, AuthUserRecord>(
    initialUsers.map((u) => [
      u.id,
      {
        ...u,
        googleSub: u.googleSub ?? null,
        emailVerifiedAt: u.emailVerifiedAt ?? null,
        email: u.email.trim().toLowerCase(),
      },
    ]),
  );
  const sessionStore = new Map<string, SessionRecord>();
  const auditStore: AuthAuditLogInput[] = [];

  return {
    async findUserByEmail(email) {
      const target = email.trim().toLowerCase();
      for (const user of userStore.values()) {
        if (!user.deletedAt && user.email === target) {
          return { ...user, permissions: [...user.permissions] };
        }
      }
      return null;
    },

    async findUserById(userId) {
      const user = userStore.get(userId);
      if (!user || user.deletedAt) return null;
      return { ...user, permissions: [...user.permissions] };
    },

    async linkGoogleIdentity(userId, googleSub, verifiedAt) {
      const user = userStore.get(userId);
      if (user && !user.googleSub) {
        user.googleSub = googleSub;
        user.emailVerifiedAt = verifiedAt;
      }
    },

    async incrementFailedLogin(userId, attempts, lockedUntil) {
      const user = userStore.get(userId);
      if (user) {
        user.failedLoginAttempts = attempts;
        user.lockedUntil = lockedUntil;
      }
    },

    async resetLoginFailuresAndMarkLogin(userId, loginAt) {
      const user = userStore.get(userId);
      if (user) {
        user.failedLoginAttempts = 0;
        user.lockedUntil = null;
        user.lastLoginAt = loginAt;
      }
    },

    async createSession(input) {
      const now = new Date();
      const session: SessionRecord = {
        id: crypto.randomUUID(),
        userId: input.userId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        revokedAt: null,
        lastSeenAt: now,
        createdAt: now,
      };
      sessionStore.set(session.id, session);
      return { ...session };
    },

    async findSessionWithUserByTokenHash(tokenHash) {
      for (const session of sessionStore.values()) {
        if (session.tokenHash === tokenHash) {
          const user = await this.findUserById(session.userId);
          if (!user) return null;
          return { session: { ...session }, user };
        }
      }
      return null;
    },

    async updateSessionExpiry(sessionId, expiresAt, lastSeenAt) {
      const session = sessionStore.get(sessionId);
      if (session) {
        session.expiresAt = expiresAt;
        session.lastSeenAt = lastSeenAt;
      }
    },

    async revokeSessionById(sessionId, revokedAt) {
      const session = sessionStore.get(sessionId);
      if (session && !session.revokedAt) {
        session.revokedAt = revokedAt;
      }
    },

    async revokeAllUserSessions(userId, revokedAt) {
      for (const session of sessionStore.values()) {
        if (session.userId === userId && !session.revokedAt) {
          session.revokedAt = revokedAt;
        }
      }
    },

    async writeAuditLog(input) {
      auditStore.push(input);
    },

    getSessionsSnapshot() {
      return Array.from(sessionStore.values());
    },

    getAuditLogsSnapshot() {
      return [...auditStore];
    },
  };
}

/**
 * Resolves the production/MySQL auth repository.
 * Fails safely whenever MySQL is unavailable or unconfigured — NEVER silently
 * authenticates against mock users in MySQL or production mode.
 */
export function resolveProductionAuthRepository(): AuthRepository {
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    throw new AuthConfigurationError(
      "Database authentication is not active (DATA_SOURCE_MODE is not set to 'mysql').",
    );
  }
  const db = getDb();
  if (!db) {
    throw new AuthConfigurationError(
      "MySQL database pool is unavailable. Check DATABASE_URL configuration.",
    );
  }
  return createDrizzleAuthRepository(db);
}
