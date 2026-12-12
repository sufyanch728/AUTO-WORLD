/**
 * Adds the sample cars in demo-cars.ts to the inventory.
 *
 *   npm run cars:add
 *
 * Only adds: a car whose stock number is already there is left exactly as it is, so edits
 * and photos made in the admin are safe and the command can be run again. Refuses to run
 * when NODE_ENV is production unless --allow-production is passed.
 */
import { connectToDatabase, disconnectFromDatabase, getMongoUri } from "@/lib/db";
import { Car } from "@/models";
import { DEMO_CARS } from "./demo-cars";
import { buildCar } from "./lib/build-car";
import { describeMongoUri, hasFlag, loadScriptEnv } from "./lib/script-env";

async function main() {
  loadScriptEnv();
  const uri = getMongoUri();
  if (!uri) throw new Error("MONGODB_URI is not set. Copy .env.example to .env.local first.");
  if (process.env.NODE_ENV === "production" && !hasFlag("--allow-production")) {
    throw new Error("Refusing to add sample cars with NODE_ENV=production.");
  }

  console.log(`Adding cars to ${describeMongoUri(uri)}`);
  await connectToDatabase();
  const now = new Date();
  const result = await Car.bulkWrite(
    DEMO_CARS.map((car) => ({
      updateOne: {
        filter: { stockNumber: car.stockNumber },
        update: { $setOnInsert: buildCar(car, now) },
        upsert: true,
      },
    })),
  );
  console.log(`${result.upsertedCount} added, ${result.matchedCount} already there`);
}

main()
  .catch((error: unknown) => {
    console.error(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectFromDatabase());
