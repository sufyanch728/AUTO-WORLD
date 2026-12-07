import { connection } from "next/server";
import { connectToDatabase, isDatabaseConfigured } from "@/lib/db";
import { log } from "@/lib/logger";

/**
 * GET /api/health: for uptime monitors (SRS 13.2). 200 when the app can reach MongoDB,
 * 503 otherwise. It reveals nothing else; the reason is in the server log.
 */
export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    if (!isDatabaseConfigured()) throw new Error("MONGODB_URI is not set");
    const mongoose = await connectToDatabase();
    await mongoose.connection.db!.admin().ping();
    return Response.json({ status: "ok" }, { headers });
  } catch (error) {
    log.error("health.database_unreachable", { error });
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
