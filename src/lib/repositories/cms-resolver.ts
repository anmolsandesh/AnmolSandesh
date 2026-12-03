import { getDb } from "@/db/client";
import { getDatabaseRuntimeConfig } from "@/db/config";
import { AuthConfigurationError } from "@/lib/auth/repository";
import type { CmsBackend } from "./cms-backend";
import { createDrizzleCmsBackend } from "./drizzle/cms-backend-mysql";
import { createInMemoryCmsBackend } from "./test-cms-backend";

let devMockSingleton: CmsBackend | null = null;

function getDevMockBackend(): CmsBackend {
  if (!devMockSingleton) {
    devMockSingleton = createInMemoryCmsBackend(true);
  }
  return devMockSingleton;
}

/**
 * Resolves the authoritative backend for CMS mutations & protected admin reads.
 * Strictly requires `DATA_SOURCE_MODE="mysql"` and a valid MySQL pool; fails closed
 * (`503 SERVICE_UNAVAILABLE` via AuthConfigurationError) otherwise—NEVER silently
 * falls back to mock data in production or unconfigured environments.
 */
export function resolveCmsBackendForProtectedOps(): CmsBackend {
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode !== "mysql") {
    throw new AuthConfigurationError(
      "CMS API operations require DATA_SOURCE_MODE=mysql and a configured MySQL connection.",
    );
  }
  const db = getDb();
  if (!db) {
    throw new AuthConfigurationError(
      "Database pool is unavailable. Check DATABASE_URL configuration.",
    );
  }
  return createDrizzleCmsBackend(db);
}

/**
 * Resolves repository backend for public GET endpoints (`GET /api/news`, `GET /api/categories`, etc.).
 * - In `production` OR `DATA_SOURCE_MODE=mysql`: strictly uses MySQL (fails safely if unavailable).
 * - Only in local non-production dev when `DATA_SOURCE_MODE=mock`: serves explicit sample/mock dataset.
 */
export function resolveCmsBackendForPublicRead(): CmsBackend {
  const config = getDatabaseRuntimeConfig();
  if (config.dataSourceMode === "mysql") {
    const db = getDb();
    if (!db) {
      throw new AuthConfigurationError("Database pool is unavailable for public query.");
    }
    return createDrizzleCmsBackend(db);
  }

  if (process.env.NODE_ENV === "production") {
    throw new AuthConfigurationError(
      "Production public API cannot serve mock data when DATA_SOURCE_MODE !== 'mysql'.",
    );
  }

  return getDevMockBackend();
}
