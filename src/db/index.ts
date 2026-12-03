import "server-only";

export { closePool, getDb, getPool, isDatabaseConfigured, requireDb } from "./client";
export type { AppDatabase } from "./client";
export { getDatabaseRuntimeConfig, isValidMysqlUrl } from "./config";
export type { DatabaseRuntimeConfig, DataSourceMode } from "./config";
export * as schema from "./schema";
