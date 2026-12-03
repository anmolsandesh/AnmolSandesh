export type DataSourceMode = "mock" | "mysql";

export interface DatabaseRuntimeConfig {
  configured: boolean;
  databaseUrl: string | null;
  poolLimit: number;
  dataSourceMode: DataSourceMode;
  includeSampleContent: boolean;
  seedSampleData: boolean;
}

export function isValidMysqlUrl(urlString: string | undefined): urlString is string {
  if (!urlString) return false;
  const trimmed = urlString.trim();
  return trimmed.startsWith("mysql://") || trimmed.startsWith("mysql2://");
}

export function getDatabaseRuntimeConfig(): DatabaseRuntimeConfig {
  const rawUrl = process.env.DATABASE_URL?.trim();
  const configured = isValidMysqlUrl(rawUrl);

  const parsedPool = Number.parseInt(process.env.DB_POOL_LIMIT ?? "10", 10);
  const poolLimit =
    Number.isFinite(parsedPool) && parsedPool >= 1 && parsedPool <= 50 ? parsedPool : 10;

  const requestedMode = process.env.DATA_SOURCE_MODE?.trim().toLowerCase();
  const dataSourceMode: DataSourceMode =
    requestedMode === "mysql" && configured ? "mysql" : "mock";

  return {
    configured,
    databaseUrl: configured ? rawUrl : null,
    poolLimit,
    dataSourceMode,
    includeSampleContent: process.env.INCLUDE_SAMPLE_CONTENT !== "false",
    seedSampleData: process.env.SEED_SAMPLE_DATA !== "false",
  };
}
