import { Suspense } from "react";
import type { SiteSettings } from "@/validations/site-settings";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { telHref } from "@/lib/contact";
import { Brand } from "./brand";
import { MobileNav } from "./mobile-nav";
import { ActiveNavList, NavList } from "./nav-list";
import { ThemeToggle } from "./theme-toggle";

/** Public header: brand, navigation and a prominent contact action (FR-UI-001, FR-UI-002). */
export function SiteHeader({ settings }: { settings: SiteSettings }) {
  const { dealershipName, logo } = settings.identity;
  const phoneHref = telHref(settings.contact.phone);

  return (
    <header className="border-line/80 bg-ink-950/85 sticky top-0 z-40 border-b backdrop-blur-md">
      <Container className="relative flex h-16 items-center justify-between gap-2 lg:gap-4">
        <Brand name={dealershipName} logo={logo} />

        <nav aria-label="Main" className="hidden md:block">
          <Suspense fallback={<NavList activePath={null} />}>
            <ActiveNavList />
          </Suspense>
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          {phoneHref && (
            <a
              href={phoneHref}
              className="text-text-muted hover:text-text hidden text-sm font-medium tabular-nums transition-colors xl:inline"
            >
              {settings.contact.phone}
            </a>
          )}
          <ThemeToggle />
          {/* Visible at every width: the header's prominent contact action (FR-UI-002). */}
          <ButtonLink href="/contact" size="sm">
            Contact us
          </ButtonLink>
          <MobileNav
            contactSlot={
              phoneHref && (
                <a href={phoneHref} className={buttonClasses("primary", "md", "w-full")}>
                  Call {settings.contact.phone}
                </a>
              )
            }
          />
        </div>
      </Container>
    </header>
  );
}
