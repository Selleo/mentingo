import { Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { useDeleteCalendarSubscription } from "~/api/mutations/calendar/useDeleteCalendarSubscription";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";

import type { ManagedCalendarSubscription } from "../calendarSubscription.types";

type CalendarSubscriptionDeleteDialogProps = {
  subscription: ManagedCalendarSubscription | null;
  onClose: () => void;
};

export function CalendarSubscriptionDeleteDialog({
  subscription,
  onClose,
}: CalendarSubscriptionDeleteDialogProps) {
  const { t } = useTranslation();
  const { mutate: deleteSubscription, isPending } = useDeleteCalendarSubscription();

  const confirmDeletion = () => {
    if (!subscription) return;

    deleteSubscription(subscription.id, { onSuccess: onClose });
  };

  return (
    <Dialog
      open={subscription !== null}
      onOpenChange={(isOpen) => !isOpen && !isPending && onClose()}
    >
      <DialogContent className="z-[100] gap-mds-24 sm:max-w-md">
        <DialogHeader className="flex-row items-start gap-mds-16 space-y-0 text-left">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-error-50 text-error-600">
            <Trash2 className="size-5" aria-hidden="true" />
          </span>
          <div className="grid gap-1.5">
            <DialogTitle>{t("calendarSubscription.delete.title")}</DialogTitle>
            <DialogDescription>
              {t("calendarSubscription.delete.description", { name: subscription?.name ?? "" })}
            </DialogDescription>
          </div>
        </DialogHeader>

        <DialogFooter>
          <Button variant="outline" disabled={isPending} onClick={onClose}>
            {t("common.button.cancel")}
          </Button>
          <Button variant="destructive" disabled={isPending} onClick={confirmDeletion}>
            {t("common.button.delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
