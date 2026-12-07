import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { once } from "node:events";
import mongoose from "mongoose";

/**
 * Portable logical backups (SRS 15.3): one Extended JSON line per document, so ObjectIds,
 * dates and numbers survive exactly, plus a manifest with per-collection counts used to
 * verify a restore. Complements, never replaces, the hosting provider's own backups
 * (MongoDB Atlas snapshots).
 */

type Db = NonNullable<typeof mongoose.connection.db>;
const { EJSON } = mongoose.mongo.BSON;

export const BACKUP_FORMAT = "car-dealership-backup";

/** Short-lived counters that are safe, and better, to start empty after a restore. */
export const SKIPPED_COLLECTIONS = new Set(["rateLimits"]);

export type Manifest = {
  format: typeof BACKUP_FORMAT;
  version: 1;
  createdAt: string;
  database: string;
  collections: Record<string, number>;
};

export async function backupDatabase(db: Db, dir: string): Promise<Manifest> {
  await mkdir(dir, { recursive: true });
  const existing = await readdir(dir);
  if (existing.length > 0) throw new Error(`The backup folder is not empty: ${dir}`);

  const names = (await db.listCollections({}, { nameOnly: true }).toArray())
    .map((c) => c.name)
    .filter((name) => !name.startsWith("system.") && !SKIPPED_COLLECTIONS.has(name))
    .sort();

  const collections: Record<string, number> = {};
  for (const name of names) {
    const out = createWriteStream(join(dir, `${name}.jsonl`), { encoding: "utf8" });
    let count = 0;
    for await (const doc of db.collection(name).find({}, { sort: { _id: 1 } })) {
      if (!out.write(`${EJSON.stringify(doc, { relaxed: false })}\n`)) await once(out, "drain");
      count += 1;
    }
    out.end();
    await once(out, "finish");
    collections[name] = count;
  }

  const manifest: Manifest = {
    format: BACKUP_FORMAT,
    version: 1,
    createdAt: new Date().toISOString(),
    database: db.databaseName,
    collections,
  };
  await writeFile(join(dir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

export async function readManifest(dir: string): Promise<Manifest> {
  const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8")) as Manifest;
  if (manifest.format !== BACKUP_FORMAT || manifest.version !== 1) {
    throw new Error("This folder is not a backup made by npm run db:backup.");
  }
  return manifest;
}

/**
 * Restores every collection in the backup and checks the counts against the manifest.
 * Collections that already hold documents are refused unless `drop` is set.
 */
export async function restoreDatabase(
  db: Db,
  dir: string,
  { drop = false }: { drop?: boolean } = {},
): Promise<Record<string, number>> {
  const manifest = await readManifest(dir);
  const names = Object.keys(manifest.collections);

  if (!drop) {
    for (const name of names) {
      if ((await db.collection(name).estimatedDocumentCount()) > 0) {
        throw new Error(`"${name}" already holds data. Use --drop to replace it.`);
      }
    }
  }

  const restored: Record<string, number> = {};
  for (const name of names) {
    const collection = db.collection(name);
    if (drop) await collection.deleteMany({});
    let batch: Record<string, unknown>[] = [];
    let count = 0;
    const lines = createInterface({ input: createReadStream(join(dir, `${name}.jsonl`)) });
    for await (const line of lines) {
      if (!line.trim()) continue;
      batch.push(EJSON.parse(line, { relaxed: false }) as Record<string, unknown>);
      if (batch.length === 500) {
        await collection.insertMany(batch, { ordered: true });
        count += batch.length;
        batch = [];
      }
    }
    if (batch.length) {
      await collection.insertMany(batch, { ordered: true });
      count += batch.length;
    }
    if (count !== manifest.collections[name]) {
      throw new Error(`"${name}": restored ${count} of ${manifest.collections[name]} documents.`);
    }
    restored[name] = count;
  }
  return restored;
}
