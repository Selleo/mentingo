import type { CompetenciesSummary } from "../competencies.types";
import type { LiveCreatorItem } from "~/modules/LiveCreators/liveCreator.types";

const countDraftChange = (items: LiveCreatorItem[], kind: LiveCreatorItem["kind"]) =>
  items
    .filter((item) => item.kind === kind)
    .reduce(
      (count, item) => count + (item.operation === "delete" ? -1 : Number(!item.baseRevision)),
      0,
    );

/** Organization totals as they would be after applying the open AI creator draft. */
export function projectDraftSummary(
  summary: CompetenciesSummary,
  items: LiveCreatorItem[],
): CompetenciesSummary {
  const draftDays = items.find((item) => item.kind === "settings")?.value.warningDays;
  const hasDraftDays = draftDays === null || typeof draftDays === "number";

  return {
    ...summary,
    warningDays: hasDraftDays ? draftDays : summary.warningDays,
    setup: {
      ...summary.setup,
      competencies: Math.max(0, summary.setup.competencies + countDraftChange(items, "competency")),
      tracks: Math.max(0, summary.setup.tracks + countDraftChange(items, "profile")),
    },
  };
}
