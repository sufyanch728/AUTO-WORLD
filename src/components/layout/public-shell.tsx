import { ChatWidget } from "@/components/chat/chat-widget";
import { Toaster } from "@/components/ui/toaster";
import { isChatEnabled } from "@/lib/chat/agent";
import { getSiteSettings } from "@/lib/site-settings";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/**
 * Header + main + footer for every public page (SRS 7.1). Used by the (public)
 * layout and by the root Not-found page, which renders outside that layout.
 */
export async function PublicShell({ children }: { children: React.ReactNode }) {
  const settings = await getSiteSettings();

  return (
    <>
      <a
        href="#main"
        className="bg-electric-500 text-ink-950 sr-only z-50 rounded-full px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <SiteHeader settings={settings} />
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <SiteFooter settings={settings} />
      <Toaster />
      {isChatEnabled() && <ChatWidget dealershipName={settings.identity.dealershipName} />}
    </>
  );
}
