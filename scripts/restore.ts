/**
 * Restores a backup made by `npm run db:backup` into the database in MONGODB_URI
 * (SRS 15.3), checks every collection's document count, then rebuilds the indexes.
 *
 *   npm run db:restore -- --from <folder>           into an empty database
 *   npm run db:restore -- --from <folder> --drop    replace existing data (asks first)
 *
 * Test restores belong in a separate database (e.g. a "-restore-test" name), never
 * over production unless you are recovering it.
 */
import { connectToDatabase, disconnectFromDatabase, getMongoUri } from "@/lib/db";
import { ALL_MODELS } from "@/models";
import { readManifest, restoreDatabase } from "./lib/backup";
import { flagValue, prompt } from "./lib/prompt";
import { describeMongoUri, hasFlag, loadScriptEnv } from "./lib/script-env";

async function main() {
  loadScriptEnv();
  const uri = getMongoUri();
  if (!uri) throw new Error("MONGODB_URI is not set.");
  const dir = flagValue("--from");
  if (!dir) throw new Error("Name the backup folder with --from <folder>.");

  const manifest = await readManifest(dir);
  const drop = hasFlag("--drop");
  console.log(
    `Restoring the backup of "${manifest.database}" from ${manifest.createdAt} into ${describeMongoUri(uri)}`,
  );
  if (drop && !hasFlag("--yes")) {
    const answer = await prompt(
      'Existing data in these collections will be replaced. Type "replace" to continue: ',
    );
    if (answer.trim() !== "replace") throw new Error("Cancelled.");
  }

  const connection = await connectToDatabase();
  const restored = await restoreDatabase(connection.connection.db!, dir, { drop });
  for (const [name, count] of Object.entries(restored))
    console.log(`  ${name}: ${count} (verified)`);

  for (const model of ALL_MODELS) await model.createIndexes();
  console.log("Indexes rebuilt. Restore complete.");
}

main()
  .catch((error: unknown) => {
    console.error(`Restore failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectFromDatabase());
