/**
 * Creates an administrator (FR-AUTH-008: there is no public registration).
 *
 *   npm run admin:create -- --email owner@example.com --name "Owner Name"
 *   npm run admin:create -- --email owner@example.com --reset-password
 *
 * The password is asked for without echoing it, twice. For automation set ADMIN_PASSWORD
 * instead; it is never accepted as a command-line argument (it would land in shell history).
 * --reset-password sets a new password on an existing account, reactivates it and ends its
 * sessions: the recovery path, since there is no self-service reset (SRS 4.2).
 */
import { connectToDatabase, disconnectFromDatabase, getMongoUri } from "@/lib/db";
import { hashPassword } from "@/lib/passwords";
import { AdminUser } from "@/models";
import { adminCreateSchema, passwordSchema } from "@/validations/admin";
import { emailSchema } from "@/validations/common";
import { describeMongoUri, hasFlag, loadScriptEnv } from "./lib/script-env";
import { flagValue, prompt } from "./lib/prompt";

async function readPassword(): Promise<string> {
  const fromEnv = process.env.ADMIN_PASSWORD;
  if (fromEnv) return fromEnv;
  if (!process.stdin.isTTY)
    throw new Error("No terminal: set ADMIN_PASSWORD to provide the password.");
  const first = await prompt("Password (min 12 characters): ", { hidden: true });
  const second = await prompt("Repeat password: ", { hidden: true });
  if (first !== second) throw new Error("The passwords don't match.");
  return first;
}

function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

async function main() {
  loadScriptEnv();
  const uri = getMongoUri() ?? fail("MONGODB_URI is not set. See .env.example.");
  const reset = hasFlag("--reset-password");

  const email = emailSchema.safeParse(flagValue("--email") ?? (await prompt("Email: ")));
  if (!email.success) fail("Enter a valid email address.");

  await connectToDatabase();
  console.log(`Database: ${describeMongoUri(uri)}`);
  const existing = await AdminUser.findOne({ email: email.data }, { _id: 1, name: 1 }).lean();

  if (reset) {
    if (!existing) fail(`No administrator with email ${email.data}.`);
    const password = passwordSchema.safeParse(await readPassword());
    if (!password.success) fail(password.error.issues[0]?.message ?? "Invalid password.");
    await AdminUser.updateOne(
      { _id: existing._id },
      {
        $set: {
          passwordHash: await hashPassword(password.data),
          passwordChangedAt: new Date(),
          isActive: true,
        },
      },
    );
    console.log(
      `✔ Password reset for ${email.data}; the account is active and old sessions have ended.`,
    );
    return;
  }

  if (existing)
    fail(
      `An administrator with email ${email.data} already exists. Use --reset-password to set a new password.`,
    );

  const input = adminCreateSchema.safeParse({
    name: flagValue("--name") ?? (await prompt("Name: ")),
    email: email.data,
    password: await readPassword(),
  });
  if (!input.success)
    fail(input.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));

  await AdminUser.create({
    name: input.data.name,
    email: input.data.email,
    passwordHash: await hashPassword(input.data.password),
    role: "Admin",
    isActive: true,
  });
  console.log(`✔ Created administrator ${input.data.email}. Sign in at /admin/login.`);
}

main()
  .catch((error: unknown) => {
    console.error(`✖ ${(error as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectFromDatabase());
