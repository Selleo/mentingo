import { useTranslation } from "react-i18next";

const READINESS_KEYS = ["changedPeople", "gainedReadiness", "lostReadiness"] as const;

/** What the checked changes mean for people's readiness. */
export function CreatorImpact({ impact }: { impact: Record<string, unknown> }) {
  const { t } = useTranslation();
  const readiness = READINESS_KEYS.flatMap((key) => {
    const value = impact[key];
    return typeof value === "number" ? [{ key, value }] : [];
  });
  return (
    <>
      {readiness.length > 0 && readiness.every(({ value }) => value === 0) && (
        <p className="text-xs leading-5 text-mds-text-body">{t("liveCreator.noReadinessImpact")}</p>
      )}
      {readiness.some(({ value }) => value !== 0) && (
        <dl className="flex flex-wrap gap-x-mds-12 gap-y-mds-4 text-xs leading-5 text-mds-text-body">
          {readiness.map(({ key, value }) => (
            <div key={key} className="flex gap-mds-4">
              <dt>{t(`liveCreator.${key}`)}:</dt>
              <dd className="font-semibold tabular-nums text-mds-text">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}
