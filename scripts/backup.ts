/**
 * Writes a logical backup of the database to a new folder (SRS 15.3).
 *
 *   npm run db:backup                       backups/<timestamp>
 *   npm run db:backup -- --out <folder>     a folder of your choice (must be empty)
 *
 * The folder holds customer contact details: keep it encrypted and out of Git, and
 * delete it under the same retention period as the live data.
 */
import { join } from "node:path";
import { connectToDatabase, disconnectFromDatabase, getMongoUri } from "@/lib/db";
import { backupDatabase } from "./lib/backup";
import { flagValue } from "./lib/prompt";
import { describeMongoUri, loadScriptEnv } from "./lib/script-env";

async function main() {
  loadScriptEnv();
  const uri = getMongoUri();
  if (!uri) throw new Error("MONGODB_URI is not set.");
  const dir = flagValue("--out") ?? join("backups", new Date().toISOString().replace(/[:.]/g, "-"));

  console.log(`Backing up ${describeMongoUri(uri)} to ${dir}`);
  const connection = await connectToDatabase();
  const manifest = await backupDatabase(connection.connection.db!, dir);
  for (const [name, count] of Object.entries(manifest.collections)) {
    console.log(`  ${name}: ${count}`);
  }
  console.log("Done. Store the folder encrypted; it contains personal data.");
}

main()
  .catch((error: unknown) => {
    console.error(`Backup failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectFromDatabase());
