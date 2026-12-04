import {
  boolean,
  char,
  datetime,
  index,
  int,
  mysqlTable,
  primaryKey,
  text,
  tinyint,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";
import { mediaAssets } from "./media";

export const ROLE_SLUGS = [
  "super_admin",
  "administrator",
  "editor",
  "sub_editor",
  "reporter",
  "content_writer",
  "epaper_manager",
  "end_user",
] as const;

export const roles = mysqlTable(
  "roles",
  {
    id: char("id", { length: 36 }).primaryKey(),
    slug: varchar("slug", { length: 40 }).notNull(),
    labelHi: varchar("label_hi", { length: 80 }).notNull(),
    labelEn: varchar("label_en", { length: 80 }).notNull(),
    description: varchar("description", { length: 255 }).notNull(),
    hierarchyRank: tinyint("hierarchy_rank", { unsigned: true }).notNull(),
    isSystem: boolean("is_system").notNull().default(true),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("uq_roles_slug").on(t.slug)],
);

export const permissions = mysqlTable(
  "permissions",
  {
    id: char("id", { length: 36 }).primaryKey(),
    code: varchar("code", { length: 64 }).notNull(),
    module: varchar("module", { length: 40 }).notNull(),
    description: varchar("description", { length: 255 }).notNull(),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("uq_permissions_code").on(t.code)],
);

export const users = mysqlTable(
  "users",
  {
    id: char("id", { length: 36 }).primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 191 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    googleSub: varchar("google_sub", { length: 128 }),
    emailVerifiedAt: datetime("email_verified_at", { mode: "date", fsp: 3 }),
    primaryRoleId: char("primary_role_id", { length: 36 })
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    assignedAdminId: char("assigned_admin_id", { length: 36 }).references(
      (): AnyMySqlColumn => users.id,
      { onDelete: "set null" },
    ),
    avatarUrl: varchar("avatar_url", { length: 500 }),
    avatarMediaId: char("avatar_media_id", { length: 36 }).references(
      (): AnyMySqlColumn => mediaAssets.id,
      { onDelete: "set null" },
    ),
    designation: varchar("designation", { length: 120 }),
    bio: text("bio"),
    isActive: boolean("is_active").notNull().default(true),
    failedLoginAttempts: int("failed_login_attempts", { unsigned: true })
      .notNull()
      .default(0),
    lockedUntil: datetime("locked_until", { mode: "date", fsp: 3 }),
    lastLoginAt: datetime("last_login_at", { mode: "date", fsp: 3 }),
    passwordChangedAt: datetime("password_changed_at", { mode: "date", fsp: 3 }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime("updated_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`),
    deletedAt: datetime("deleted_at", { mode: "date", fsp: 3 }),
  },
  (t) => [
    uniqueIndex("uq_users_email").on(t.email),
    uniqueIndex("uq_users_google_sub").on(t.googleSub),
    index("idx_users_active_role").on(t.isActive, t.primaryRoleId, t.deletedAt),
    index("idx_users_assigned_admin").on(t.assignedAdminId),
  ],
);

export const userRoles = mysqlTable(
  "user_roles",
  {
    id: char("id", { length: 36 }).primaryKey(),
    userId: char("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: char("role_id", { length: 36 })
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    assignedBy: char("assigned_by", { length: 36 }).references(
      (): AnyMySqlColumn => users.id,
      { onDelete: "set null" },
    ),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("uq_user_roles_pair").on(t.userId, t.roleId)],
);

export const rolePermissions = mysqlTable(
  "role_permissions",
  {
    roleId: char("role_id", { length: 36 })
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: char("permission_id", { length: 36 })
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [primaryKey({ name: "pk_role_permissions", columns: [t.roleId, t.permissionId] })],
);

export const sessions = mysqlTable(
  "sessions",
  {
    id: char("id", { length: 36 }).primaryKey(),
    userId: char("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: char("token_hash", { length: 64 }).notNull(),
    ipAddress: varchar("ip_address", { length: 45 }),
    userAgent: varchar("user_agent", { length: 512 }),
    expiresAt: datetime("expires_at", { mode: "date", fsp: 3 }).notNull(),
    revokedAt: datetime("revoked_at", { mode: "date", fsp: 3 }),
    lastSeenAt: datetime("last_seen_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    uniqueIndex("uq_sessions_token_hash").on(t.tokenHash),
    index("idx_sessions_user_active").on(t.userId, t.revokedAt, t.expiresAt),
  ],
);

export const passwordResetTokens = mysqlTable(
  "password_reset_tokens",
  {
    id: char("id", { length: 36 }).primaryKey(),
    userId: char("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: char("token_hash", { length: 64 }).notNull(),
    requestedIp: varchar("requested_ip", { length: 45 }),
    expiresAt: datetime("expires_at", { mode: "date", fsp: 3 }).notNull(),
    usedAt: datetime("used_at", { mode: "date", fsp: 3 }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [
    uniqueIndex("uq_prt_token_hash").on(t.tokenHash),
    index("idx_prt_user_expires").on(t.userId, t.expiresAt),
  ],
);
