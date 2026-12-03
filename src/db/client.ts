import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql, { type Pool } from "mysql2/promise";
import { getDatabaseRuntimeConfig } from "./config";
import * as schema from "./schema";

export type AppDatabase = MySql2Database<typeof schema>;

interface GlobalDbState {
  pool?: Pool;
  db?: AppDatabase;
  configuredUrl?: string;
}

const globalForDb = globalThis as typeof globalThis & {
  __anmolSandeshDbState?: GlobalDbState;
};

function assertServerRuntime(): void {
  if (typeof window !== "undefined") {
    throw new Error("Database client cannot be initialized in browser code.");
  }
}

export function isDatabaseConfigured(): boolean {
  assertServerRuntime();
  return getDatabaseRuntimeConfig().configured;
}

/**
 * Returns the shared `mysql2/promise` pool, reusing a global singleton across
 * Next.js hot reloads and Hostinger Node.js worker requests.
 * Returns `null` safely if `DATABASE_URL` is not configured.
 */
export function getPool(): Pool | null {
  assertServerRuntime();
  const config = getDatabaseRuntimeConfig();
  if (!config.configured || !config.databaseUrl) {
    return null;
  }

  const existing = globalForDb.__anmolSandeshDbState;
  if (existing?.pool && existing.configuredUrl === config.databaseUrl) {
    return existing.pool;
  }

  const pool = mysql.createPool({
    uri: config.databaseUrl,
    connectionLimit: config.poolLimit,
    waitForConnections: true,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    charset: "utf8mb4",
    timezone: "Z",
    connectTimeout: 10000,
  });

  const db = drizzle(pool, { schema, mode: "default" });
  globalForDb.__anmolSandeshDbState = {
    pool,
    db,
    configuredUrl: config.databaseUrl,
  };

  return pool;
}

/**
 * Returns the typed Drizzle MySQL database instance, or `null` when
 * `DATABASE_URL` is absent.
 */
export function getDb(): AppDatabase | null {
  assertServerRuntime();
  const pool = getPool();
  if (!pool) return null;
  return globalForDb.__anmolSandeshDbState?.db ?? null;
}

/**
 * Strict accessor for CLI scripts and MySQL-explicit adapters.
 * Throws a sanitized message without revealing credentials or hosts.
 */
export function requireDb(): AppDatabase {
  const db = getDb();
  if (!db) {
    throw new Error(
      "DATABASE_URL is not configured or does not use a mysql:// connection string.",
    );
  }
  return db;
}

export async function closePool(): Promise<void> {
  const pool = globalForDb.__anmolSandeshDbState?.pool;
  if (pool) {
    await pool.end();
    globalForDb.__anmolSandeshDbState = undefined;
  }
}
