import { Skeleton } from "@/components/ui/skeleton";

export function AdminPageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
      {description && <p className="text-text-muted mt-1">{description}</p>}
    </div>
  );
}

export function AdminPageSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-5 w-80" />
      <Skeleton className="mt-6 h-48" />
    </div>
  );
}
