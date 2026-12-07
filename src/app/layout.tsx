import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import "./globals.css";

// Self-hosted (no build-time call to Google Fonts).
const display = localFont({
  src: "../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2",
  variable: "--font-display",
  weight: "300 700",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: SITE_DEFAULTS.identity.dealershipName,
    template: `%s | ${SITE_DEFAULTS.identity.dealershipName}`,
  },
  description: SITE_DEFAULTS.hero.text,
};

export const viewport: Viewport = {
  themeColor: "#05070d",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
