import { Breadcrumbs, type Crumb } from "./breadcrumbs";
import { Container } from "./container";

/** Title band used at the top of inner public pages. */
export function PageHeader({
  title,
  description,
  breadcrumbs,
}: {
  title: string;
  description?: string;
  breadcrumbs?: readonly Crumb[];
}) {
  return (
    <div className="border-line relative overflow-hidden border-b">
      <div aria-hidden className="bg-hero-glow pointer-events-none absolute inset-0 opacity-70" />
      <Container className="relative py-10 sm:py-14">
        {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h1>
        {description && <p className="text-text-muted mt-3 max-w-2xl text-lg">{description}</p>}
      </Container>
    </div>
  );
}
