/**
 * Deactivates (or reactivates) an administrator (FR-AUTH-008, SRS 8.3.3). A deactivated
 * account cannot sign in, and its existing sessions are refused on their next request.
 *
 *   npm run admin:deactivate -- --email someone@example.com
 *   npm run admin:deactivate -- --email someone@example.com --reactivate
 *
 * Refuses to deactivate the last active administrator, which would lock everyone out.
 */
import { connectToDatabase, disconnectFromDatabase, getMongoUri } from "@/lib/db";
import { AdminUser } from "@/models";
import { emailSchema } from "@/validations/common";
import { describeMongoUri, hasFlag, loadScriptEnv } from "./lib/script-env";
import { flagValue, prompt } from "./lib/prompt";

function fail(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

async function main() {
  loadScriptEnv();
  const uri = getMongoUri() ?? fail("MONGODB_URI is not set. See .env.example.");
  const email = emailSchema.safeParse(flagValue("--email") ?? (await prompt("Email: ")));
  if (!email.success) fail("Enter a valid email address.");
  const reactivate = hasFlag("--reactivate");

  await connectToDatabase();
  console.log(`Database: ${describeMongoUri(uri)}`);
  const admin = await AdminUser.findOne({ email: email.data }, { isActive: 1 }).lean();
  if (!admin) fail(`No administrator with email ${email.data}.`);

  if (reactivate) {
    await AdminUser.updateOne({ _id: admin._id }, { $set: { isActive: true } });
    console.log(`✔ Reactivated ${email.data}.`);
    return;
  }
  if (!admin.isActive) {
    console.log(`${email.data} is already inactive.`);
    return;
  }
  const othersActive = await AdminUser.countDocuments({ isActive: true, _id: { $ne: admin._id } });
  if (othersActive === 0) fail("This is the last active administrator. Create another one first.");

  await AdminUser.updateOne({ _id: admin._id }, { $set: { isActive: false } });
  console.log(`✔ Deactivated ${email.data}. Their sessions end on their next request.`);
}

main()
  .catch((error: unknown) => {
    console.error(`✖ ${(error as Error).message}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectFromDatabase());
