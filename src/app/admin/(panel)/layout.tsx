import Link from "next/link";
import { Suspense } from "react";
import { AdminNav, NavLinks } from "@/components/admin/admin-nav";
import { AdminUserMenu } from "@/components/admin/admin-user-menu";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Toaster } from "@/components/ui/toaster";

/**
 * Admin shell. The frame is static; the signed-in user streams in. Access control is not
 * done here: layouts and pages render separately, so every page calls requireAdmin().
 */
export default function PanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <aside className="border-line bg-ink-900/60 flex flex-col gap-4 border-b p-4 lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0 lg:p-6">
        <div className="flex items-center justify-between">
          <Link href="/admin" className="text-lg font-bold tracking-tight">
            Admin
          </Link>
          <Link href="/" className="text-text-subtle hover:text-text text-sm lg:hidden">
            View site ↗
          </Link>
        </div>
        <Suspense fallback={<NavLinks />}>
          <AdminNav />
        </Suspense>
        <Link
          href="/"
          target="_blank"
          className="text-text-subtle hover:text-text mt-auto hidden text-sm lg:block"
        >
          View site ↗
        </Link>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-line flex h-16 items-center justify-end gap-3 border-b px-4 sm:px-8">
          <ThemeToggle />
          <Suspense fallback={null}>
            <AdminUserMenu />
          </Suspense>
        </header>
        <main className="flex-1 px-4 py-8 sm:px-8">{children}</main>
      </div>
      <Toaster />
    </div>
  );
}
