import { useTranslation } from "react-i18next";

import { useVoiceUsage } from "~/api/queries/useVoiceUsage";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "~/components/ui/card";
import { Progress } from "~/components/ui/progress";

import { VoiceTimeRequest } from "./VoiceTimeRequest";

export function VoiceUsage() {
  const { t, i18n } = useTranslation();
  const { data, error } = useVoiceUsage();
  if (error && !data) return <p role="status">{t("voiceLimits.unavailable")}</p>;
  if (!data) return null;
  const hours = (milliseconds: number) =>
    new Intl.NumberFormat(i18n.language, {
      style: "unit",
      unit: "hour",
      maximumFractionDigits: 2,
    }).format(milliseconds / 3600000);
  const [year, month] = data.period.split("-").map(Number);
  const renewal =
    data.period === "trial"
      ? t("voiceLimits.trial")
      : new Date(Date.UTC(year, month, 1)).toLocaleDateString(i18n.language, {
          timeZone: "Europe/Warsaw",
          dateStyle: "medium",
        });
  const period =
    data.period === "trial"
      ? ""
      : new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(i18n.language, {
          timeZone: "Europe/Warsaw",
          month: "long",
          year: "numeric",
        });
  const values = [
    [t("voiceLimits.base"), hours(data.baseMinutes * 60000)],
    [t("voiceLimits.adjustment"), hours(data.adjustment * 60000)],
    [t("voiceLimits.total"), hours(data.total)],
    [t("voiceLimits.used"), hours(data.used)],
    [t("voiceLimits.remaining"), hours(data.remaining)],
    [t("voiceLimits.individual"), hours(data.individualMinutes * 60000)],
    [t("voiceLimits.renewal"), renewal],
  ];
  return (
    <Card id="voice-usage" role="region" aria-label={t("voiceLimits.name")}>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          {t("voiceLimits.name")} <span className="text-base tabular-nums">{data.percent}%</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <Progress
          aria-label={t("voiceLimits.used")}
          value={Math.min(100, data.percent)}
          max={100}
          className="h-2 bg-muted"
          indicatorClassName={data.percent >= 80 ? "bg-amber-600" : "bg-primary"}
        />
        <dl className="grid grid-cols-2 gap-5 lg:grid-cols-4">
          {values.map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
      <CardFooter className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {period && period + " · "}
          {t("voiceLimits.updated")} {new Date(data.asOf).toLocaleString(i18n.language)}
        </p>
        <VoiceTimeRequest key={data.period} period={data.period} pending={data.pendingRequest} />
      </CardFooter>
    </Card>
  );
}
