import "server-only";
import mongoose from "mongoose";

/**
 * Cached Mongoose connection (SRS 9.2). One connection per server instance, reused
 * across requests and hot reloads. Only MONGODB_URI is needed here, so data scripts
 * and builds do not require the other server credentials.
 */

type Cache = { promise: Promise<typeof mongoose> | null };
const globalForDb = globalThis as typeof globalThis & { __mongoose?: Cache };
const cache: Cache = (globalForDb.__mongoose ??= { promise: null });

export function getMongoUri(): string | undefined {
  const uri = process.env.MONGODB_URI?.trim();
  return uri ? uri : undefined;
}

export function isDatabaseConfigured(): boolean {
  return getMongoUri() !== undefined;
}

export async function connectToDatabase(): Promise<typeof mongoose> {
  const uri = getMongoUri();
  if (!uri) {
    throw new Error("MONGODB_URI is required. See .env.example.");
  }

  cache.promise ??= mongoose
    .connect(uri, {
      // Indexes are built by `npm run db:indexes` (and the seed script), not on every cold start.
      autoIndex: process.env.NODE_ENV !== "production",
      serverSelectionTimeoutMS: 10_000,
      maxPoolSize: 10,
    })
    .catch((error: unknown) => {
      cache.promise = null; // allow a retry on the next call
      throw error;
    });

  return cache.promise;
}

export async function disconnectFromDatabase(): Promise<void> {
  if (cache.promise) {
    cache.promise = null;
    await mongoose.disconnect();
  }
}
