/**
 * Starts the app for the end-to-end suite (SRS 14.2) against a throwaway database:
 * in-memory MongoDB, demo seed data and a test administrator, then a production build
 * and `next start`. Playwright runs this as its web server and stops it afterwards.
 *
 *   E2E_SKIP_BUILD=1   reuse the existing .next build (it must have been built by this
 *                      script, so its prerendered pages hold the seed data)
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server";
import { E2E_ADMIN, E2E_PORT } from "./config";

const children = new Set<ChildProcess>();

const TSX = ["node_modules/tsx/dist/cli.mjs", "--conditions=react-server"];
const NEXT = ["node_modules/next/dist/bin/next"];

/** Runs Node directly (no shell), so arguments with spaces stay intact on every platform. */
function run(args: string[], env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { env, stdio: "inherit" });
    children.add(child);
    child.on("exit", (code) => {
      children.delete(child);
      if (code === 0) resolve();
      else reject(new Error(`${args.slice(0, 2).join(" ")} exited with ${code}`));
    });
  });
}

async function main() {
  const mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  const siteUrl = `http://localhost:${E2E_PORT}`;
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    MONGODB_URI: mongo.getUri("car-dealership-e2e"),
    NEXT_PUBLIC_SITE_URL: siteUrl,
    AUTH_SECRET: randomBytes(32).toString("hex"),
    AUTH_URL: siteUrl,
    // Third-party services stay off so the suite never sends email or calls CAPTCHA.
    EMAIL_SERVER: "",
    TURNSTILE_SECRET_KEY: "",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
    RATE_LIMIT_STORE_URL: "",
    LOG_LEVEL: "warn",
  };

  const shutdown = async () => {
    for (const child of children) child.kill();
    await mongo.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await run([...TSX, "scripts/seed.ts"], env);
  await run(
    [...TSX, "scripts/create-admin.ts", "--email", E2E_ADMIN.email, "--name", E2E_ADMIN.name],
    {
      ...env,
      ADMIN_PASSWORD: E2E_ADMIN.password,
    },
  );
  if (!process.env.E2E_SKIP_BUILD) await run([...NEXT, "build"], env);
  await run([...NEXT, "start", "-p", String(E2E_PORT)], env);
}

main().catch((error: unknown) => {
  console.error(error);
  for (const child of children) child.kill();
  process.exit(1);
});
