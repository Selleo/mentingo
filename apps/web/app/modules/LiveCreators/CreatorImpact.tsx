import { useTranslation } from "react-i18next";
import { z } from "zod";

import { BranchTimeline } from "~/modules/Admin/Automations/Builder/components/BranchTimeline";
import { SimulationEmailPreview } from "~/modules/Admin/Automations/Builder/components/SimulationEmailPreview";

import { CreatorChanges } from "./CreatorChanges";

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
      <CreatorChanges changes={impact.changes} itemName={itemName} />
      <dl className="flex flex-wrap gap-4">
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
      {deletions.success &&
        deletions.data.map((entry) => (
          <p key={entry.operationId}>
            {itemName(entry.operationId)} · {t("liveCreator.deletionImpact", entry)}
          </p>
        ))}
      {result.success && (
        <>
          <BranchTimeline steps={result.data.steps} />
          {result.data.previews.map((preview) => (
            <details key={preview.stepId}>
              <summary>{preview.subject}</summary>
              <SimulationEmailPreview subject={preview.subject} html={preview.html} />
            </details>
          ))}
        </>
      )}
    </>
  );
}
