import { signOutAction } from "@/app/admin/actions";
import { getCurrentAdmin } from "@/lib/admin-session";

/** Who is signed in, plus sign-out (FR-AUTH-006). Pages enforce access themselves. */
export async function AdminUserMenu() {
  const admin = await getCurrentAdmin();
  if (!admin) return null;
  return (
    <div className="flex items-center gap-4">
      <div className="hidden text-right sm:block">
        <p className="text-sm font-medium">{admin.name}</p>
        <p className="text-text-subtle text-xs">{admin.email}</p>
      </div>
      <form action={signOutAction}>
        <button
          type="submit"
          className="border-line text-text-muted hover:border-electric-400/60 hover:text-text rounded-full border px-4 py-2 text-sm font-medium transition-colors"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
