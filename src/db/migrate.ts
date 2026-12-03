import path from "node:path";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { closePool, requireDb } from "./client";
import { loadLocalEnvForCli } from "./cli-env";
import { getDatabaseRuntimeConfig } from "./config";

async function runMigrations(): Promise<void> {
  loadLocalEnvForCli();
  const config = getDatabaseRuntimeConfig();

  if (!config.configured) {
    console.error(
      "[db:migrate] DATABASE_URL is not configured. Copy .env.example to .env.local and configure a local mysql:// URL first.",
    );
    process.exitCode = 1;
    return;
  }

  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PRODUCTION_MIGRATION !== "YES_APPLY_TO_PROD"
  ) {
    console.error(
      "[db:migrate] Blocked in NODE_ENV=production. Verify backup and set ALLOW_PRODUCTION_MIGRATION=YES_APPLY_TO_PROD only for intentional releases.",
    );
    process.exitCode = 1;
    return;
  }

  const db = requireDb();
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  console.log(`[db:migrate] Applying SQL migrations from ${migrationsFolder}...`);
  await migrate(db, { migrationsFolder });
  console.log("[db:migrate] Migrations applied successfully.");
}

runMigrations()
  .catch((error: unknown) => {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "UNKNOWN";
    console.error(`[db:migrate] Migration failed cleanly (code: ${code}).`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
