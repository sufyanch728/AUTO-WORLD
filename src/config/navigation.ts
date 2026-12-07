/** Public navigation (FR-UI-001). */

export type ListKey = "compare" | "favourites";

export type NavItem = {
  href: string;
  label: string;
  /** Items that show how many entries a browser-stored list holds. */
  countOf?: ListKey;
};

export const PUBLIC_NAV: readonly NavItem[] = [
  { href: "/", label: "Home" },
  { href: "/cars", label: "Cars" },
  { href: "/compare", label: "Compare", countOf: "compare" },
  { href: "/favourites", label: "Favourites", countOf: "favourites" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

/** Home matches only itself; every other item also matches its nested pages. */
export function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
