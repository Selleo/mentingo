import { useTranslation } from "react-i18next";

import ErrorPage from "~/components/ErrorPage/ErrorPage";
import { PageHeader } from "~/components/PageHeader/PageHeader";
import { Skeleton } from "~/components/ui/skeleton";

import type { ReactNode } from "react";

export function PhishingLoading() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-4">
      <span className="sr-only">{t("phishing.loading")}</span>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}

export function PhishingError({ onRetry }: { onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <ErrorPage
      title={t("phishing.serviceError")}
      actionLabel={t("phishing.retry")}
      onAction={onRetry ?? (() => window.location.reload())}
      className="min-h-[50vh]"
    />
  );
}

export function PhishingEmpty({ message }: { message: string }) {
  return (
    <div className="rounded-mds-card border border-dashed border-mds-border-strong px-5 py-12 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

export function PhishingHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return <PageHeader title={title} description={description} actions={actions} />;
}
