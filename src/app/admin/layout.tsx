import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s | Admin" },
  robots: { index: false, follow: false },
};

/** Admin area (SRS 5.9 to 5.12): outside the public shell, never indexed or framed. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <div className="bg-ink-950 flex min-h-dvh flex-col">{children}</div>;
}
