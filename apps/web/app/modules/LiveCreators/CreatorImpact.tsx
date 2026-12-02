import { ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { BranchTimeline } from "~/modules/Admin/Automations/Builder/components/BranchTimeline";
import { SimulationEmailPreview } from "~/modules/Admin/Automations/Builder/components/SimulationEmailPreview";

const deleted = z.array(
  z.object({
    operationId: z.string(),
    evidence: z.number(),
    history: z.number(),
    attachments: z.number(),
    achievements: z.number(),
  }),
);
const simulation = z.object({
  steps: z.array(
    z.object({
      stepId: z.string(),
      type: z.enum(["trigger", "condition", "send_email"]),
      field: z.string().optional(),
      matchedCount: z.number(),
      skippedCount: z.number(),
      failedCount: z.number(),
      trueCount: z.number(),
      falseCount: z.number(),
    }),
  ),
  previews: z.array(z.object({ stepId: z.string(), subject: z.string(), html: z.string() })),
});
export function CreatorImpact({
  impact,
  itemName,
}: {
  impact: Record<string, unknown>;
  itemName: (id: string) => string;
}) {
  const { t } = useTranslation();
  const deletions = deleted.safeParse(impact.deletions);
  const result = simulation.safeParse(impact.simulation);
  return (
    <>
      {impact.changedPeople === 0 && impact.gainedReadiness === 0 && impact.lostReadiness === 0 ? (
        <p className="border-t pt-3 text-sm text-muted-foreground">
          {t("liveCreator.noReadinessImpact")}
        </p>
      ) : (
        <dl className="flex flex-wrap gap-4 empty:hidden">
          {(["changedPeople", "gainedReadiness", "lostReadiness"] as const).map(
            (key) =>
              typeof impact[key] === "number" && (
                <div key={key}>
                  <dt className="text-xs text-muted-foreground">{t(`liveCreator.${key}`)}</dt>
                  <dd className="font-medium">{String(impact[key])}</dd>
                </div>
              ),
          )}
        </dl>
      )}
      {deletions.success &&
        deletions.data.map((entry) => (
          <p key={entry.operationId}>
            {itemName(entry.operationId)} · {t("liveCreator.deletionImpact", entry)}
          </p>
        ))}
      {result.success && result.data.steps.some((step) => step.type !== "trigger") && (
        <section className="space-y-3 border-t pt-3">
          <h3 className="text-sm font-semibold">{t("automations.simulation")}</h3>
          <BranchTimeline steps={result.data.steps} />
          {result.data.previews.map((preview) => (
            <details key={preview.stepId} className="group border-t pt-3">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
                <ChevronRight
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground group-open:rotate-90"
                />
                {preview.subject}
              </summary>
              <SimulationEmailPreview subject={preview.subject} html={preview.html} />
            </details>
          ))}
        </section>
      )}
    </>
  );
}
