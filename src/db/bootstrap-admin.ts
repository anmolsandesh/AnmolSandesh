import crypto from "node:crypto";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { and, eq, isNull } from "drizzle-orm";
import { hashPassword } from "@/lib/auth/password";
import { validateAdminBootstrapInput } from "./bootstrap-helpers";
import { loadLocalEnvForCli } from "./cli-env";
import { closePool, requireDb } from "./client";
import { getDatabaseRuntimeConfig } from "./config";
import { activityLogs, roles, userRoles, users } from "./schema";

async function promptMissingValues(authMode: "password" | "google") {
  const rl = readline.createInterface({ input, output });
  try {
    const name =
      process.env.BOOTSTRAP_ADMIN_NAME?.trim() ||
      (await rl.question("Super Admin Full Name: "));
    const email =
      process.env.BOOTSTRAP_ADMIN_EMAIL?.trim() ||
      (await rl.question("Super Admin Email: "));
    const password =
      authMode === "google"
        ? undefined
        : process.env.BOOTSTRAP_ADMIN_PASSWORD ||
          (await rl.question("Super Admin Password (min 12 chars, mixed case + digit/symbol): "));
    return { name, email, password };
  } finally {
    rl.close();
  }
}

async function runBootstrap(): Promise<void> {
  loadLocalEnvForCli();
  const config = getDatabaseRuntimeConfig();

  if (!config.configured) {
    console.error(
      "[db:bootstrap-admin] DATABASE_URL is not configured. Configure a local or target mysql:// URL first.",
    );
    process.exitCode = 1;
    return;
  }

  const confirmFlag = process.env.BOOTSTRAP_CONFIRM;
  const authMode =
    process.env.BOOTSTRAP_AUTH_MODE?.trim().toLowerCase() === "google"
      ? "google"
      : "password";
  const allowedEmail = process.env.ADMIN_ALLOWED_EMAIL?.trim();

  const prompted =
    authMode === "google" && process.env.BOOTSTRAP_ADMIN_EMAIL
      ? {
          name: process.env.BOOTSTRAP_ADMIN_NAME ?? "Anmol Sandesh Super Admin",
          email: process.env.BOOTSTRAP_ADMIN_EMAIL,
          password: undefined,
        }
      : process.env.BOOTSTRAP_ADMIN_EMAIL && process.env.BOOTSTRAP_ADMIN_PASSWORD
        ? {
            name: process.env.BOOTSTRAP_ADMIN_NAME ?? "System Administrator",
            email: process.env.BOOTSTRAP_ADMIN_EMAIL,
            password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
          }
        : input.isTTY
          ? await promptMissingValues(authMode)
          : {
              name: process.env.BOOTSTRAP_ADMIN_NAME,
              email: process.env.BOOTSTRAP_ADMIN_EMAIL,
              password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
            };

  const validation = validateAdminBootstrapInput({
    confirmFlag,
    authMode,
    allowedEmail,
    name: prompted.name,
    email: prompted.email,
    password: prompted.password,
  });

  if (
    !validation.ok ||
    !validation.normalizedEmail ||
    !validation.name ||
    (authMode === "password" && !prompted.password)
  ) {
    console.error(`[db:bootstrap-admin] Validation rejected: ${validation.message}`);
    process.exitCode = 1;
    return;
  }

  const db = requireDb();

  const [superAdminRole] = await db
    .select()
    .from(roles)
    .where(eq(roles.slug, "super_admin"))
    .limit(1);

  if (!superAdminRole) {
    console.error(
      "[db:bootstrap-admin] Role 'super_admin' not found. Run `npm run db:migrate` and `npm run db:seed` first.",
    );
    process.exitCode = 1;
    return;
  }

  // Enforce single-bootstrap safety: abort if any active super_admin already exists
  const [existingSuperAdmin] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.primaryRoleId, superAdminRole.id),
        eq(users.isActive, true),
        isNull(users.deletedAt),
      ),
    )
    .limit(1);

  if (existingSuperAdmin) {
    console.error(
      "[db:bootstrap-admin] An active Super Admin already exists. Bootstrap script refused to overwrite or add duplicate privileged accounts.",
    );
    process.exitCode = 1;
    return;
  }

  // Passwordless Google-only Super Admin uses an unusable non-scrypt sentinel
  const passwordHash =
    authMode === "google"
      ? "!OAUTH_NO_PASSWORD!"
      : await hashPassword(prompted.password!);
  const newUserId = crypto.randomUUID();

  await db.transaction(async (tx) => {
    await tx.insert(users).values({
      id: newUserId,
      name: validation.name!,
      email: validation.normalizedEmail!,
      passwordHash,
      primaryRoleId: superAdminRole.id,
      designation: "प्रमुख व्यवस्थापक (Super Admin)",
      isActive: true,
      passwordChangedAt: authMode === "google" ? null : new Date(),
    });

    await tx.insert(userRoles).values({
      id: crypto.randomUUID(),
      userId: newUserId,
      roleId: superAdminRole.id,
      assignedBy: newUserId,
    });

    await tx.insert(activityLogs).values({
      id: crypto.randomUUID(),
      actorUserId: newUserId,
      actorName: validation.name!,
      actorRoleSlug: "super_admin",
      action: "auth.admin.bootstrapped",
      entityType: "user",
      entityId: newUserId,
      entityLabel: validation.normalizedEmail!,
      status: "success",
      details:
        authMode === "google"
          ? "Initial Google-only Super Admin created via authorized bootstrap CLI"
          : "Initial Super Admin created via authorized bootstrap CLI",
    });
  });

  console.log(
    `[db:bootstrap-admin] Initial Super Admin (${authMode}) provisioned cleanly (id=${newUserId}). Clear bootstrap environment variables before continuing.`,
  );
}

runBootstrap()
  .catch((error: unknown) => {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "UNKNOWN";
    console.error(`[db:bootstrap-admin] Failed cleanly (code: ${code}).`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
