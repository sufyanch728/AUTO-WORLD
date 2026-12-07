import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminPageHeader, AdminPageSkeleton } from "@/components/admin/admin-page";
import { requireAdmin } from "@/lib/admin-session";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const admin = await requireAdmin("/admin");
  return (
    <>
      <AdminPageHeader
        title={`Welcome, ${admin.name.split(" ")[0]}`}
        description="Manage your dealership website."
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Link
          href="/"
          target="_blank"
          className="border-line bg-ink-900 rounded-card hover:border-electric-500/50 border p-6 transition-colors"
        >
          <p className="font-semibold">View the website ↗</p>
          <p className="text-text-muted mt-1 text-sm">See the public site as visitors do.</p>
        </Link>
        <Link
          href="/admin/account"
          className="border-line bg-ink-900 rounded-card hover:border-electric-500/50 border p-6 transition-colors"
        >
          <p className="font-semibold">Your account</p>
          <p className="text-text-muted mt-1 text-sm">Change your password.</p>
        </Link>
      </div>
    </>
  );
}
