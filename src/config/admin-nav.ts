/** Admin navigation. Links are convenience only; every page checks the session itself. */
export const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/cars", label: "Vehicles" },
  { href: "/admin/account", label: "Account" },
] as const;

export function isActiveAdminPath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  return href === "/admin"
    ? pathname === "/admin"
    : pathname === href || pathname.startsWith(`${href}/`);
}
