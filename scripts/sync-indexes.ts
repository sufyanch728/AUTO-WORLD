/**
 * Creates the indexes declared in the models (SRS 8.6). Run after deploying a schema
 * change; production does not build indexes automatically on connect.
 *
 *   npm run db:indexes             create missing indexes
 *   npm run db:indexes -- --drop   also drop indexes no longer declared (Mongoose syncIndexes)
 */
import { connectToDatabase, disconnectFromDatabase, getMongoUri } from "@/lib/db";
import { ALL_MODELS } from "@/models";
import { describeMongoUri, hasFlag, loadScriptEnv } from "./lib/script-env";

async function main() {
  loadScriptEnv();
  const uri = getMongoUri();
  if (!uri) throw new Error("MONGODB_URI is not set.");
  console.log(`Indexing ${describeMongoUri(uri)}`);
  await connectToDatabase();

  for (const model of ALL_MODELS) {
    if (hasFlag("--drop")) {
      const dropped = await model.syncIndexes();
      console.log(
        `${model.collection.name}: synced${dropped.length ? `, dropped ${dropped.join(", ")}` : ""}`,
      );
    } else {
      await model.createIndexes();
      console.log(`${model.collection.name}: ok`);
    }
  }
}

main()
  .catch((error: unknown) => {
    console.error(`Index sync failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectFromDatabase());
