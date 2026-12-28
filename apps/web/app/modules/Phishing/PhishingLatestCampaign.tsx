import { useTranslation } from "react-i18next";

import { usePhishingReport } from "~/api/queries/usePhishingReport";
import { KpiStrip } from "~/components/KpiStrip/KpiStrip";
import { Skeleton } from "~/components/ui/skeleton";

import { OUTCOMES, PHISHING_RISKY_ACTIONS, countOutcomes, percentOf } from "./phishingReport.utils";

import type { PhishingCampaign } from "./phishingCampaigns.utils";
import type { KpiStripItem } from "~/components/KpiStrip/KpiStrip";

/** Results of the newest campaign. Needs permission to read campaign reports. */
export function PhishingLatestCampaign({ campaign: { id, name } }: { campaign: PhishingCampaign }) {
  const { t } = useTranslation();
  const { data: report, isPending } = usePhishingReport(id);

  if (isPending) return <Skeleton className="h-40 w-full rounded-mds-card" />;
  if (!report) return null;

  const { totals, riskyAction } = report;
  const tracksSubmissions = riskyAction === PHISHING_RISKY_ACTIONS.SUBMITTED;
  const noActionCount = countOutcomes(totals)[OUTCOMES.NO_ACTION];

  const toShareItem = (key: string, label: string, count: number): KpiStripItem => {
    const share = percentOf(count, totals.recipients);
    return { key, label, value: count, unit: `(${share}%)`, rate: share };
  };

  return (
    <section className="flex flex-col gap-mds-12">
      <h2 className="text-base font-bold text-mds-text">
        {t("phishing.latestCampaign", { name })}
      </h2>
      <KpiStrip
        ariaLabel={t("phishing.latestCampaign", { name })}
        items={[
          {
            key: "sent",
            label: t("phishing.metrics.sent"),
            value: totals.sent,
            unit: `/ ${totals.recipients}`,
            rate: percentOf(totals.sent, totals.recipients),
          },
          toShareItem("clicked", t("phishing.metrics.clicked"), totals.clicked),
          ...(tracksSubmissions
            ? [toShareItem("submitted", t("phishing.metrics.submitted"), totals.submitted)]
            : []),
          toShareItem("noAction", t("phishing.outcomes.noAction"), noActionCount),
        ].map((item) => ({
          ...item,
          isHighlighted: item.key === riskyAction && totals.risky > 0,
        }))}
      />
    </section>
  );
}
