import { CALENDAR_SUBSCRIPTION_ERROR_CODES, CALENDAR_SUBSCRIPTION_STATUSES } from "@repo/shared";
import { formatDistanceToNow } from "date-fns";
import {
  CalendarRange,
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useSyncCalendarSubscription } from "~/api/mutations/calendar/useSyncCalendarSubscription";
import { useCalendarSubscriptions } from "~/api/queries/calendar/useCalendarSubscriptions";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { getDateLocale } from "~/utils/getDateLocale";

import { CalendarSubscriptionDeleteDialog } from "./CalendarSubscriptionDeleteDialog";
import { CalendarSubscriptionFormDialog } from "./CalendarSubscriptionFormDialog";

import type { ManagedCalendarSubscription } from "../calendarSubscription.types";

type CalendarSubscriptionsManageDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type SubscriptionFormState = { isOpen: boolean; subscription: ManagedCalendarSubscription | null };

const CLOSED_FORM_STATE: SubscriptionFormState = { isOpen: false, subscription: null };

export function CalendarSubscriptionsManageDialog({
  open,
  onOpenChange,
}: CalendarSubscriptionsManageDialogProps) {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const { data: subscriptions = [], isLoading } = useCalendarSubscriptions(language);
  const [formState, setFormState] = useState<SubscriptionFormState>(CLOSED_FORM_STATE);
  const [subscriptionToDelete, setSubscriptionToDelete] =
    useState<ManagedCalendarSubscription | null>(null);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="z-[90] max-h-[88dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("calendarSubscription.manage.title")}</DialogTitle>
            <DialogDescription>{t("calendarSubscription.manage.description")}</DialogDescription>
          </DialogHeader>

          <div className="flex justify-end">
            <Button
              className="gap-2"
              onClick={() => setFormState({ isOpen: true, subscription: null })}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t("calendarSubscription.action.add")}
            </Button>
          </div>

          {isLoading && <Skeleton className="h-20 w-full" />}

          {!isLoading && !subscriptions.length && (
            <p className="rounded-mds-card border border-dashed border-mds-border p-mds-24 text-center text-mds-body-sm text-mds-text-muted">
              {t("calendarSubscription.manage.empty")}
            </p>
          )}

          <ul className="flex flex-col gap-mds-8">
            {subscriptions.map((subscription) => (
              <CalendarSubscriptionManageRow
                key={subscription.id}
                subscription={subscription}
                onEdit={() => setFormState({ isOpen: true, subscription })}
                onDelete={() => setSubscriptionToDelete(subscription)}
              />
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      <CalendarSubscriptionFormDialog
        open={formState.isOpen}
        subscription={formState.subscription}
        onOpenChange={(isOpen) => !isOpen && setFormState(CLOSED_FORM_STATE)}
      />

      <CalendarSubscriptionDeleteDialog
        subscription={subscriptionToDelete}
        onClose={() => setSubscriptionToDelete(null)}
      />
    </>
  );
}

type CalendarSubscriptionManageRowProps = {
  subscription: ManagedCalendarSubscription;
  onEdit: () => void;
  onDelete: () => void;
};

function CalendarSubscriptionManageRow({
  subscription,
  onEdit,
  onDelete,
}: CalendarSubscriptionManageRowProps) {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const { mutate: syncSubscription, isPending: isSyncPending } = useSyncCalendarSubscription();
  const isSyncing = subscription.status === CALENDAR_SUBSCRIPTION_STATUSES.SYNCING || isSyncPending;

  const syncedLabel = subscription.lastSuccessfulSyncAt
    ? t("calendarSubscription.status.syncedAgo", {
        time: formatDistanceToNow(new Date(subscription.lastSuccessfulSyncAt), {
          addSuffix: true,
          locale: getDateLocale(language),
        }),
      })
    : t("calendarSubscription.status.synced");

  const statusLine = match(subscription.status)
    .with(CALENDAR_SUBSCRIPTION_STATUSES.SYNCED, () => (
      <p className="flex items-center gap-1.5 text-mds-body-sm text-mds-text-muted">
        <CircleCheck className="size-3.5 shrink-0 text-success-600" aria-hidden="true" />
        {syncedLabel}
      </p>
    ))
    .with(CALENDAR_SUBSCRIPTION_STATUSES.SYNCING, () => (
      <p className="flex items-center gap-1.5 text-mds-body-sm text-mds-text-muted">
        <LoaderCircle className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
        {t("calendarSubscription.status.syncing")}
      </p>
    ))
    .with(CALENDAR_SUBSCRIPTION_STATUSES.ERROR, () => (
      <p className="flex items-center gap-1.5 text-mds-body-sm text-mds-text-error">
        <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
        {t(
          `calendarSubscription.status.error.${subscription.errorCode ?? CALENDAR_SUBSCRIPTION_ERROR_CODES.FEED_UNREACHABLE}`,
        )}
      </p>
    ))
    .exhaustive();

  return (
    <li className="flex items-center gap-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface px-mds-16 py-mds-12">
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-mds-control"
        style={{
          backgroundColor: `color-mix(in srgb, ${subscription.defaultColor} 12%, transparent)`,
          color: subscription.defaultColor,
        }}
        aria-hidden="true"
      >
        <CalendarRange className="size-5" />
      </span>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <p className="truncate text-mds-body font-semibold text-mds-text">{subscription.name}</p>
        {statusLine}
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <Button
          variant="ghost"
          size="sm"
          className="size-9 p-0"
          disabled={isSyncing}
          onClick={() => syncSubscription(subscription.id)}
          aria-label={t("calendarSubscription.action.sync")}
          title={t("calendarSubscription.action.sync")}
        >
          <RefreshCw className={cn("size-4", isSyncing && "animate-spin")} aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="size-9 p-0"
          onClick={onEdit}
          aria-label={t("calendarSubscription.action.edit")}
          title={t("calendarSubscription.action.edit")}
        >
          <Pencil className="size-4" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="size-9 p-0 text-mds-text-error hover:bg-error-50 hover:text-error-700"
          onClick={onDelete}
          aria-label={t("calendarSubscription.action.delete")}
          title={t("calendarSubscription.action.delete")}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}
