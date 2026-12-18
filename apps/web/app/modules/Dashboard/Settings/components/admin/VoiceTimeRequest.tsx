import { Clock3, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useRequestVoiceTime } from "~/api/mutations/useRequestVoiceTime";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Textarea } from "~/components/ui/textarea";

import type { GetVoiceUsageResponse } from "~/api/generated-api";

type Props = {
  period: string;
  pending?: NonNullable<GetVoiceUsageResponse["data"]>["pendingRequest"];
};

export function VoiceTimeRequest({ period, pending }: Props) {
  const { t, i18n } = useTranslation();
  const request = useRequestVoiceTime();
  const [open, setOpen] = useState(false);
  const [hours, setHours] = useState("");
  const [note, setNote] = useState("");
  const poolHours = Number(hours);
  const valid = Number.isInteger(poolHours) && poolHours > 0 && poolHours <= 10000;
  const amount = (value: number, unit: string) =>
    new Intl.NumberFormat(i18n.language, { style: "unit", unit }).format(value);
  if (pending)
    return (
      <div
        role="status"
        className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm"
      >
        <Clock3 size={16} aria-hidden="true" />
        <strong>{t("voiceLimits.request.pending")}</strong>
        <span>{pending.period === "trial" ? t("voiceLimits.trial") : pending.period}</span>
        {pending.poolHours > 0 && (
          <span>
            {t("voiceLimits.total")} +{amount(pending.poolHours, "hour")}
          </span>
        )}
        {pending.personMinutes > 0 && (
          <span>
            {t("voiceLimits.individual")} +{amount(pending.personMinutes, "minute")}
          </span>
        )}
      </div>
    );
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (request.isPending) return;
        setOpen(next);
        if (next) request.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus aria-hidden="true" size={16} className="mr-2" />
          {t("voiceLimits.request.title")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("voiceLimits.request.title")}</DialogTitle>
          <DialogDescription>{t("voiceLimits.request.intro")}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!valid || request.isPending) return;
            request.mutate(
              { period, poolHours, ...(note.trim() && { customerNote: note.trim() }) },
              {
                onSuccess: () => {
                  setOpen(false);
                  setHours("");
                  setNote("");
                },
              },
            );
          }}
        >
          <label className="grid gap-2 text-sm font-medium">
            {t("voiceLimits.request.pool")}
            <Input
              type="number"
              min={1}
              max={10000}
              step={1}
              placeholder="5"
              value={hours}
              onChange={(event) => setHours(event.target.value)}
            />
          </label>
          <label className="grid gap-2 text-sm font-medium">
            {t("voiceLimits.request.notes")}
            <Textarea
              rows={3}
              maxLength={500}
              className="h-auto resize-y py-3"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <p className="text-sm text-muted-foreground">{t("voiceLimits.request.confirm")}</p>
          {request.isError && (
            <p role="alert" className="text-sm text-destructive">
              {t("voiceLimits.request.error")}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={!valid || request.isPending}>
              {t("voiceLimits.request.send")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
