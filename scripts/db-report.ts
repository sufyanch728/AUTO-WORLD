/**
 * A read-only summary of the database: record counts, every car with its status, price and
 * photo count, recent enquiries and test drives, admins and the main site settings.
 *
 *   npm run db:report            print the summary
 *   npm run db:report -- --save  also write it to reports/db-report-<date>.txt
 *
 * Nothing is changed. Saved reports contain customer names, so reports/ is git-ignored.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import { connectToDatabase, disconnectFromDatabase, getMongoUri } from "@/lib/db";
import { describeMongoUri, hasFlag, loadScriptEnv } from "./lib/script-env";

type Doc = Record<string, unknown>;

const lines: string[] = [];
const out = (line = "") => {
  lines.push(line);
  console.log(line);
};

/** Fixed-width table: every column as wide as its longest value. */
function table(headers: string[], rows: string[][]): void {
  if (rows.length === 0) return out("  (none)");
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i]!.length)));
  const line = (cells: string[]) =>
    "  " +
    cells
      .map((c, i) => c.padEnd(widths[i]!))
      .join("   ")
      .trimEnd();
  out(line(headers));
  out(line(widths.map((w) => "-".repeat(w))));
  rows.forEach((r) => out(line(r)));
}

const text = (v: unknown) => (v === null || v === undefined || v === "" ? "-" : String(v));
const when = (v: unknown) =>
  v instanceof Date ? v.toISOString().slice(0, 16).replace("T", " ") : "-";
const STATUS_ORDER = ["Available", "Reserved", "Sold", "Draft", "Archived"];

async function main() {
  loadScriptEnv();
  const uri = getMongoUri();
  if (!uri) throw new Error("MONGODB_URI is not set.");
  await connectToDatabase();
  const db = mongoose.connection.db!;
  const find = (name: string, sort: Record<string, 1 | -1> = {}, limit = 0) =>
    db.collection<Doc>(name).find({}, { sort, limit }).toArray();

  out(`Database report: ${describeMongoUri(uri)}`);
  out(`Generated ${when(new Date())} UTC`);

  out("\nCollections");
  const names = (await db.listCollections().toArray()).map((c) => c.name).sort();
  table(
    ["Collection", "Records"],
    await Promise.all(names.map(async (n) => [n, String(await db.collection(n).countDocuments())])),
  );

  out("\nCars (Available and Reserved are shown on the site)");
  const cars = (await find("cars")).sort(
    (a, b) =>
      STATUS_ORDER.indexOf(String(a.status)) - STATUS_ORDER.indexOf(String(b.status)) ||
      String(a.title).localeCompare(String(b.title)),
  );
  const currency = ((await db.collection<Doc>("siteSettings").findOne()) as Doc | null)
    ?.regional as Doc | undefined;
  table(
    ["Status", "Year", "Car", `Price (${text(currency?.currency ?? "PKR")})`, "Photos"],
    cars.map((c) => [
      text(c.status),
      text(c.year),
      text(c.title),
      typeof c.price === "number" ? c.price.toLocaleString("en") : "-",
      String(Array.isArray(c.images) ? c.images.length : 0),
    ]),
  );

  out("\nEnquiries (latest 10)");
  table(
    ["Status", "Name", "Phone", "Email", "Received (UTC)"],
    (await find("enquiries", { createdAt: -1 }, 10)).map((e) => [
      text(e.status),
      text(e.name),
      text(e.phone),
      text(e.email),
      when(e.createdAt),
    ]),
  );

  out("\nTest drives (latest 10)");
  table(
    ["Status", "Name", "Phone", "Requested (UTC)"],
    (await find("testDriveRequests", { createdAt: -1 }, 10)).map((t) => [
      text(t.status),
      text(t.name),
      text(t.phone),
      when(t.createdAt),
    ]),
  );

  out("\nAdmins");
  table(
    ["Email", "Name", "Last sign-in (UTC)"],
    (await find("adminUsers")).map((a) => [text(a.email), text(a.name), when(a.lastLoginAt)]),
  );

  const settings = (await db.collection<Doc>("siteSettings").findOne()) as Doc | null;
  const identity = (settings?.identity ?? {}) as Doc;
  const contact = (settings?.contact ?? {}) as Doc;
  out("\nSite settings");
  out(`  Name:   ${text(identity.dealershipName)}`);
  out(`  Logo:   ${identity.logo ? text((identity.logo as Doc).url) : "none"}`);
  out(`  Phone:  ${text(contact.phone)}`);
  out(`  Email:  ${text(contact.email)}`);

  if (hasFlag("--save")) {
    const dir = path.join(process.cwd(), "reports");
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, `db-report-${new Date().toISOString().slice(0, 10)}.txt`);
    await writeFile(file, lines.join("\n") + "\n", "utf8");
    console.log(`\nSaved to ${path.relative(process.cwd(), file)}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectFromDatabase());
