import { useParams } from "@remix-run/react";
import { useMemo } from "react";

import { useCompetencyOriginals } from "~/api/queries/liveCreators/useCompetencyOriginals";
import { useSavedEmailTemplates } from "~/api/queries/liveCreators/useSavedEmailTemplates";
import { useAutomation } from "~/api/queries/useAutomation";
import { useAutomationTemplates } from "~/api/queries/useAutomationTemplates";
import { useCompetenciesSummary } from "~/api/queries/useCompetenciesSummary";

import type { CreatorOriginals } from "./creatorViewContext";
import type { LiveCreatorItem, LiveCreatorSnapshot } from "./liveCreator.types";

const savedIds = (items: LiveCreatorItem[], kind: LiveCreatorItem["kind"]) =>
  items
    .filter((item) => item.kind === kind && item.baseRevision)
    .map((item) => item.id)
    .sort();

/** Saved versions of the competencies, categories and profiles that a draft edits. */
export const useSavedCompetencyConfiguration = (items: LiveCreatorItem[]) =>
  useCompetencyOriginals({
    categories: savedIds(items, "category"),
    competencies: savedIds(items, "competency"),
    profiles: savedIds(items, "profile"),
  });

/** Loads what the draft replaces, so the author can see the difference before asking for a review. */
export function useCreatorOriginals({ domain, items }: LiveCreatorSnapshot): CreatorOriginals {
  const { id } = useParams();
  const isCompetencies = domain === "competencies";
  const automation = useAutomation(isCompetencies || !id ? "" : id).data;
  const { data: saved } = useSavedCompetencyConfiguration(items);
  const savedTemplates = useAutomationTemplates(!isCompetencies).data;
  const templateIds = items
    .filter(
      (item) =>
        item.kind === "emailTemplate" &&
        savedTemplates?.some(
          ({ reference }) => reference.type === "custom" && reference.id === item.id,
        ),
    )
    .map((item) => item.id)
    .sort();
  const emails = useSavedEmailTemplates(templateIds).data;
  const settingsId = items.find((item) => item.kind === "settings")?.id;
  const summary = useCompetenciesSummary(Boolean(settingsId)).data;

  return useMemo(() => {
    const originals: CreatorOriginals = new Map();
    if (automation) {
      const { name, description, workflow } = automation;
      originals.set(automation.id, { name, description, rootStepId: workflow.rootStepId });
      for (const step of workflow.steps) originals.set(step.id, { ...step });
    }
    for (const { id: emailId, name, subject, content } of emails ?? [])
      if (emailId) originals.set(emailId, { name, subject, content });
    for (const row of Object.values(saved ?? {}).flat()) originals.set(row.id, { ...row });
    if (settingsId && summary) originals.set(settingsId, { warningDays: summary.warningDays });
    return originals;
  }, [automation, emails, saved, settingsId, summary]);
}
