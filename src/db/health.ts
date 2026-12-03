import { sql } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "./client";

export type DatabaseHealthStatus = "healthy" | "unconfigured" | "unreachable" | "error";

export interface DatabaseHealthResult {
  configured: boolean;
  ok: boolean;
  status: DatabaseHealthStatus;
  latencyMs: number | null;
  checkedAt: string;
  code: string;
}

function sanitizeDbErrorCode(error: unknown): string {
  if (typeof error === "object" && error !== null && "code" in error) {
    const raw = String((error as { code?: unknown }).code);
    if (
      raw === "ECONNREFUSED" ||
      raw === "ETIMEDOUT" ||
      raw === "ENOTFOUND" ||
      raw === "ER_ACCESS_DENIED_ERROR" ||
      raw === "ER_BAD_DB_ERROR" ||
      raw === "PROTOCOL_CONNECTION_LOST"
    ) {
      return raw;
    }
  }
  return "DB_QUERY_FAILED";
}

/**
 * Verifies live MySQL/MariaDB connectivity with `SELECT 1` without leaking
 * hostnames, usernames, passwords, or connection strings.
 */
export async function checkDatabaseHealth(): Promise<DatabaseHealthResult> {
  const checkedAt = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    return {
      configured: false,
      ok: false,
      status: "unconfigured",
      latencyMs: null,
      checkedAt,
      code: "NOT_CONFIGURED",
    };
  }

  const db = getDb();
  if (!db) {
    return {
      configured: false,
      ok: false,
      status: "unconfigured",
      latencyMs: null,
      checkedAt,
      code: "POOL_UNAVAILABLE",
    };
  }

  const startedAt = performance.now();
  try {
    await db.execute(sql`SELECT 1 AS ok`);
    const latencyMs = Math.round(performance.now() - startedAt);
    return {
      configured: true,
      ok: true,
      status: "healthy",
      latencyMs,
      checkedAt,
      code: "CONNECTED",
    };
  } catch (error: unknown) {
    const code = sanitizeDbErrorCode(error);
    const status: DatabaseHealthStatus =
      code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "ENOTFOUND"
        ? "unreachable"
        : "error";
    return {
      configured: true,
      ok: false,
      status,
      latencyMs: null,
      checkedAt,
      code,
    };
  }
}
