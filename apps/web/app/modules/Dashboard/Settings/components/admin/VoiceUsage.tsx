import { useTranslation } from "react-i18next";

import { useVoiceUsage } from "~/api/queries/useVoiceUsage";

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
    <section className="space-y-3 rounded-lg border p-4" aria-label={t("voiceLimits.name")}>
      <h3 className="flex justify-between font-semibold">
        {t("voiceLimits.name")} <span>{data.percent}%</span>
      </h3>
      <progress
        aria-label={t("voiceLimits.used")}
        value={Math.min(100, data.percent)}
        max={100}
        className="w-full"
      />
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {values.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">
        {t("voiceLimits.updated")} {new Date(data.asOf).toLocaleString(i18n.language)}
      </p>
    </section>
  );
}
