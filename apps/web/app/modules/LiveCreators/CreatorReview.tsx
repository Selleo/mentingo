import { RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";
import { z } from "zod";

import { Button } from "~/components/ui/button";

import { CreatorConfirmations } from "./CreatorConfirmations";
import { CreatorImpact } from "./CreatorImpact";
import { creatorItemLabel } from "./creatorItemPresentation";
import { CreatorVerdict } from "./CreatorVerdict";
import { useCreatorCheck } from "./useCreatorCheck";

import type { CreatorNames } from "./creatorChangeDetails";
import type { CreatorBlocker } from "./CreatorVerdict";
import type { LiveCreatorItem } from "./liveCreator.types";

export type CreatorPreview = {
  previewToken: string;
  issues: string[];
  deletions: string[];
  verifierIds: string[];
  impact: Record<string, unknown>;
};

const issuesSchema = z
  .object({
    issues: z.array(
      z.object({
        code: z.string(),
        stepId: z.string().optional(),
        placeholder: z.string().optional(),
      }),
    ),
  })
  .catch({ issues: [] });
const sharedTemplatesSchema = z
  .array(
    z.object({
      templateId: z.string(),
      name: z.string(),
      automations: z.array(z.object({ id: z.string(), name: z.string() })),
    }),
  )
  .catch([]);
const deletionsSchema = z
  .array(
    z.object({
      operationId: z.string(),
      evidence: z.number(),
      history: z.number(),
      attachments: z.number(),
      achievements: z.number(),
    }),
  )
  .catch([]);

type CreatorReviewProps = {
  /** Every change in the draft, used to name the ones a problem or a confirmation refers to. */
  items: LiveCreatorItem[];
  /** The changes to apply. */
  operationIds: string[];
  names: CreatorNames;
  pending: boolean;
  /** What applying means for this draft, for example that a new automation starts switched off. */
  applyNote?: string;
  preview: (operationIds: string[]) => Promise<CreatorPreview>;
  apply: (input: {
    operationIds: string[];
    previewToken: string;
    confirmedDeletionIds: string[];
    confirmedVerifierIds: string[];
    confirmedSharedTemplateIds: string[];
    applicationId: string;
  }) => Promise<void>;
  onShow: (id: string) => void;
  onRevise?: (instruction: string) => void;
  /** Explains a failed check that would fail again. Other failures can be retried. */
  explainFailure?: (error: unknown) => string | undefined;
};

/** The last step before a draft goes live: a check, the consent it needs and one button. */
export function CreatorReview({
  items,
  operationIds,
  names,
  pending,
  applyNote,
  preview,
  apply,
  onShow,
  onRevise,
  explainFailure,
}: CreatorReviewProps) {
  const { t } = useTranslation();
  const [applying, setApplying] = useState(false);
  const { check, key, recheck, recheckAfter } = useCreatorCheck({
    operationIds,
    paused: pending,
    preview,
  });
  const result = check.status === "done" ? check.preview : undefined;
  const failure = check.status === "failed" ? explainFailure?.(check.error) : undefined;
  // Consent belongs to one checked selection, so it is stored together with it.
  const [consent, setConsent] = useState<{ key: string; ids: string[] }>();
  const applicationId = useMemo(() => key && crypto.randomUUID(), [key]);
  const confirmed = consent?.key === key ? consent.ids : [];

  const itemName = (id: string) => {
    const item = items.find((entry) => entry.id === id);
    return item ? creatorItemLabel(item, t) : t("liveCreator.reviewing.anotherItem");
  };

  const stepIssues = issuesSchema.parse(result?.impact.simulation).issues;
  const blockers = new Map<string, CreatorBlocker>();
  for (const code of new Set(result?.issues)) {
    const message = t(`automationBuilder.condition.issues.${code}`, {
      defaultValue: t(code, { defaultValue: t("liveCreator.reviewing.unknownIssue") }),
    });
    const places = blockers.get(message)?.places ?? [];
    for (const issue of stepIssues) {
      if (issue.code !== code) continue;
      const label = [issue.stepId && itemName(issue.stepId), issue.placeholder]
        .filter(Boolean)
        .join(": ");
      if (label && !places.some((place) => place.label === label))
        places.push({ id: issue.stepId, label });
    }
    blockers.set(message, { message, places });
  }

  const state = match({ check, blocked: blockers.size > 0 })
    .with({ check: { status: "checking" } }, () => "checking" as const)
    .with({ check: { status: "failed" } }, () => "failed" as const)
    .with({ blocked: true }, () => "blocked" as const)
    .otherwise(() => "ready" as const);

  const sharedTemplates = sharedTemplatesSchema.parse(result?.impact.sharedTemplates);
  const deletionImpact = deletionsSchema.parse(result?.impact.deletions);
  const deletionDetail = (id: string) => {
    const entry = deletionImpact.find(({ operationId }) => operationId === id);
    return entry && t("liveCreator.deletionImpact", entry);
  };
  const confirmations = {
    shared: sharedTemplates.map((template) => ({
      id: `shared:${template.templateId}`,
      label: t("liveCreator.confirmShared", {
        name: template.name,
        automations: template.automations.map((entry) => entry.name).join(", "),
      }),
    })),
    deletions: (result?.deletions ?? []).map((id) => ({
      id: `deletion:${id}`,
      label: t("liveCreator.confirmDeletion", { name: itemName(id) }),
      detail: deletionDetail(id),
    })),
    verifiers: (result?.verifierIds ?? []).map((id) => ({
      id: `verifier:${id}`,
      label: t("liveCreator.confirmVerifier", {
        name: names.person(id) ?? t("liveCreator.reviewing.selectedPerson"),
      }),
    })),
  };
  const required = Object.values(confirmations).flat();
  const missing = required.filter(({ id }) => !confirmed.includes(id)).length;
  const footerNote = match(state)
    .with("ready", () =>
      missing ? t("liveCreator.reviewing.missingConfirmations", { count: missing }) : applyNote,
    )
    .otherwise(() => undefined);

  async function applySelected() {
    if (!result) return;
    setApplying(true);
    try {
      await apply({
        previewToken: result.previewToken,
        operationIds,
        applicationId,
        confirmedSharedTemplateIds: sharedTemplates.map(({ templateId }) => templateId),
        confirmedDeletionIds: result.deletions,
        confirmedVerifierIds: result.verifierIds,
      });
    } catch (error) {
      recheckAfter(error);
    } finally {
      setApplying(false);
    }
  }

  const revise = () =>
    onRevise?.(
      [
        t("liveCreator.fixBrief"),
        ...[...blockers.values()].map(({ message, places }) =>
          [message, places.map(({ label }) => label).join(", ")].filter(Boolean).join(" — "),
        ),
      ].join("\n"),
    );

  return (
    <div className="flex flex-col gap-mds-12" data-testid="live-creator-review">
      <CreatorVerdict
        state={state}
        blockers={[...blockers.values()]}
        onShow={onShow}
        failure={failure}
      />
      <CreatorConfirmations
        confirmations={required}
        confirmed={confirmed}
        disabled={pending || applying}
        onChange={(ids) => setConsent({ key, ids })}
      />
      {result && <CreatorImpact impact={result.impact} />}
      {footerNote && <p className="text-xs leading-5 text-mds-text-body">{footerNote}</p>}
      {state === "failed" && !failure && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="w-full gap-mds-8"
          onClick={recheck}
        >
          <RotateCcw aria-hidden className="size-4" />
          {t("competencies.retry")}
        </Button>
      )}
      {state === "blocked" && onRevise && (
        <Button type="button" size="sm" className="w-full" onClick={revise}>
          {t("liveCreator.revise")}
        </Button>
      )}
      {state !== "failed" && state !== "blocked" && (
        <Button
          type="button"
          size="sm"
          className="w-full"
          data-testid="live-creator-apply"
          aria-busy={applying}
          disabled={pending || applying || state !== "ready" || missing > 0}
          onClick={() => void applySelected()}
        >
          {t(applying ? "liveCreator.reviewing.applying" : "liveCreator.apply")}
        </Button>
      )}
    </div>
  );
}
