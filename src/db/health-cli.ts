import { closePool } from "./client";
import { loadLocalEnvForCli } from "./cli-env";
import { checkDatabaseHealth } from "./health";

async function main(): Promise<void> {
  loadLocalEnvForCli();
  const result = await checkDatabaseHealth();
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) {
    process.exitCode = 1;
  }
}

main()
  .catch(() => {
    console.error("[db:health] Unexpected health check failure.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
