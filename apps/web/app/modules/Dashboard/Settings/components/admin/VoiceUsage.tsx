import { useTranslation } from "react-i18next";

import { useVoiceUsage } from "~/api/queries/useVoiceUsage";
import { Progress } from "~/components/ui/progress";

import { SettingsSection } from "../SettingsSection";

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
    <SettingsSection
      id="voice-usage"
      role="region"
      aria-label={t("voiceLimits.name")}
      title={t("voiceLimits.name")}
      headerAside={
        <span className="text-sm font-semibold tabular-nums text-mds-text">{data.percent}%</span>
      }
      contentClassName="flex flex-col gap-mds-24"
      footer={
        <>
          <p className="mr-auto text-xs text-mds-text-muted">
            {period && period + " · "}
            {t("voiceLimits.updated")} {new Date(data.asOf).toLocaleString(i18n.language)}
          </p>
          <VoiceTimeRequest key={data.period} period={data.period} pending={data.pendingRequest} />
        </>
      }
    >
      <Progress
        aria-label={t("voiceLimits.used")}
        value={Math.min(100, data.percent)}
        max={100}
        className="h-2 bg-muted"
        indicatorClassName={data.percent >= 80 ? "bg-amber-600" : "bg-primary"}
      />
      <dl className="grid grid-cols-2 gap-mds-16 xl:grid-cols-4">
        {values.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-mds-text-muted">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums text-mds-text">{value}</dd>
          </div>
        ))}
      </dl>
    </SettingsSection>
  );
}
