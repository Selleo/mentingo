import { isAxiosError } from "axios";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { Button } from "~/components/ui/button";

import { CreatorImpact } from "./CreatorImpact";
import { excludedOperations } from "./liveCreatorDraft";

import type { LiveCreatorItem } from "./liveCreator.types";

export type CreatorPreview = {
  previewToken: string;
  issues: string[];
  deletions: string[];
  verifierIds: string[];
  impact: Record<string, unknown>;
};

export function CreatorReview({
  items,
  pending,
  preview,
  apply,
  labelForVerifier,
}: {
  items: LiveCreatorItem[];
  pending: boolean;
  preview: (operationIds: string[]) => Promise<CreatorPreview>;
  apply: (input: {
    operationIds: string[];
    previewToken: string;
    confirmedDeletionIds: string[];
    confirmedVerifierIds: string[];
    confirmedSharedTemplateIds: string[];
    applicationId: string;
  }) => Promise<void>;
  labelForVerifier?: (id: string) => string;
}) {
  const { t } = useTranslation();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [deletions, setDeletions] = useState<string[]>([]);
  const [shared, setShared] = useState<string[]>([]);
  const [verifiers, setVerifiers] = useState<string[]>([]);
  const [result, setResult] = useState<CreatorPreview>();
  const [applicationId, setApplicationId] = useState(() => crypto.randomUUID());
  const excluded = excludedOperations(items, skipped);
  const selected = items.filter((item) => !excluded.has(item.id));
  const label = (item: LiveCreatorItem) => {
    const value = item.value;
    if (typeof value.name === "string" && value.name) return value.name;
    if (value.name && typeof value.name === "object") {
      const name = Object.values(value.name).find(
        (entry) => typeof entry === "string" && entry.trim(),
      );
      if (typeof name === "string") return name;
    }
    if (item.kind === "step") {
      if (value.type === "condition") return t("automationBuilder.condition.title");
      if (value.type === "send_email") return t("automations.sendEmail");
      const config = value.config as { eventKind?: string } | undefined;
      if (typeof config?.eventKind === "string")
        return t("emailTemplates.events." + config.eventKind, { defaultValue: config.eventKind });
    }
    return t(`liveCreator.kind.${item.kind}`);
  };
  const itemName = (id: string) => {
    const item = items.find((entry) => entry.id === id);
    return item ? label(item) : id;
  };
  function select(id: string) {
    setSkipped((values) =>
      values.includes(id) ? values.filter((value) => value !== id) : [...values, id],
    );
    setResult(undefined);
    setDeletions([]);
    setVerifiers([]);
    setShared([]);
    setApplicationId(crypto.randomUUID());
  }
  const impact = result?.impact;
  const sharedTemplates = z
    .array(
      z.object({
        templateId: z.string(),
        name: z.string(),
        automations: z.array(z.object({ id: z.string(), name: z.string() })),
      }),
    )
    .catch([])
    .parse(impact?.sharedTemplates);
  return (
    <div className="space-y-3">
      <ul className="grid gap-1">
        {items.map((item) => (
          <li key={item.id}>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!excluded.has(item.id)}
                disabled={pending || (excluded.has(item.id) && !skipped.includes(item.id))}
                onChange={() => select(item.id)}
              />
              {label(item)}
              {item.operation === "delete" && (
                <span className="text-error-700">{t("common.button.delete")}</span>
              )}
            </label>
            {item.rationale && (
              <p className="ml-5 text-xs text-muted-foreground">{item.rationale}</p>
            )}
            {!!item.sourceRefs?.length && (
              <p className="ml-5 text-xs text-muted-foreground">{item.sourceRefs.join(", ")}</p>
            )}
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        variant="outline"
        disabled={pending || !selected.length}
        onClick={() =>
          void preview(selected.map((item) => item.id))
            .then((next) => {
              setResult(next);
              setDeletions([]);
              setVerifiers([]);
              setShared([]);
              setApplicationId(crypto.randomUUID());
            })
            .catch(() => undefined)
        }
      >
        {t("liveCreator.preview")}
      </Button>
      {result && (
        <div className="space-y-3">
          {impact && <CreatorImpact impact={impact} itemName={itemName} />}
          {result.issues.map((issue) => (
            <p role="alert" key={issue}>
              {t(`automationBuilder.condition.issues.${issue}`, {
                defaultValue: t(issue, { defaultValue: issue }),
              })}
            </p>
          ))}
          {sharedTemplates.map((template) => (
            <label key={template.templateId} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shared.includes(template.templateId)}
                onChange={(event) =>
                  setShared((current) =>
                    event.target.checked
                      ? [...current, template.templateId]
                      : current.filter((id) => id !== template.templateId),
                  )
                }
              />
              {t("liveCreator.confirmShared", {
                name: template.name,
                automations: template.automations.map((entry) => entry.name).join(", "),
              })}
            </label>
          ))}
          {result.deletions.map((id) => (
            <label key={id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={deletions.includes(id)}
                onChange={(event) =>
                  setDeletions((current) =>
                    event.target.checked
                      ? [...current, id]
                      : current.filter((value) => value !== id),
                  )
                }
              />
              {t("liveCreator.confirmDeletion", { name: itemName(id) })}
            </label>
          ))}
          {result.verifierIds.map((id) => (
            <label key={id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={verifiers.includes(id)}
                onChange={(event) =>
                  setVerifiers((current) =>
                    event.target.checked
                      ? [...current, id]
                      : current.filter((value) => value !== id),
                  )
                }
              />
              {t("liveCreator.confirmVerifier", { name: labelForVerifier?.(id) ?? id })}
            </label>
          ))}
          <Button
            size="sm"
            disabled={
              pending ||
              !!result.issues.length ||
              !sharedTemplates.every((entry) => shared.includes(entry.templateId)) ||
              !result.deletions.every((id) => deletions.includes(id)) ||
              !result.verifierIds.every((id) => verifiers.includes(id))
            }
            onClick={() =>
              void apply({
                previewToken: result.previewToken,
                operationIds: selected.map((item) => item.id),
                applicationId,
                confirmedSharedTemplateIds: shared,
                confirmedDeletionIds: deletions,
                confirmedVerifierIds: verifiers,
              }).catch((error) => {
                if (isAxiosError(error) && error.response?.status === 409) setResult(undefined);
              })
            }
          >
            {t("liveCreator.apply")}
          </Button>
        </div>
      )}
    </div>
  );
}
