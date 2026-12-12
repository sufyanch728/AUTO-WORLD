import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { InlineScript } from "@/components/ui/inline-script";
import { getSiteSettings } from "@/lib/site-settings";
import "./globals.css";

// Self-hosted (no build-time call to Google Fonts).
const display = localFont({
  src: "../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2",
  variable: "--font-display",
  weight: "300 700",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export async function generateMetadata(): Promise<Metadata> {
  const { identity, content } = await getSiteSettings();
  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: identity.dealershipName,
      template: `%s | ${identity.dealershipName}`,
    },
    description: content.hero.text,
  };
}

export const viewport: Viewport = {
  themeColor: "#05070d",
  colorScheme: "dark light",
};

/** Applies the saved theme before first paint. The key matches THEME_STORAGE_KEY. */
const THEME_SCRIPT = `try{if(localStorage.getItem("theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script sets data-theme before React hydrates.
    <html lang="en" className={`${display.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <InlineScript html={THEME_SCRIPT} />
      </head>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
