import { Skeleton } from "~/components/ui/skeleton";

export function EmptyState({ text, testId }: { text: string; testId?: string }) {
  return (
    <div
      className="rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-24 text-center"
      data-testid={testId}
    >
      <p className="text-sm text-mds-text-muted">{text}</p>
    </div>
  );
}

export function MainFeedSkeleton() {
  return (
    <>
      <Skeleton className="h-28 w-full rounded-mds-card" />
      <Skeleton className="h-28 w-full rounded-mds-card" />
      <Skeleton className="h-28 w-full rounded-mds-card" />
    </>
  );
}

export function MessagesSkeleton() {
  return (
    <>
      <Skeleton className="h-16 w-3/4" />
      <Skeleton className="ml-auto h-16 w-2/3" />
    </>
  );
}
