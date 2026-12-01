import { isAxiosError } from "axios";
import { ChevronRight, CircleAlert, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";

import { changesSchema, CreatorChanges } from "./CreatorChanges";
import { CreatorImpact } from "./CreatorImpact";
import { creatorItemLabel, creatorItemPresentation } from "./creatorItemPresentation";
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
  onRevise,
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
  onRevise?: (instruction: string) => void;
  labelForVerifier?: (id: string) => string;
}) {
  const { t } = useTranslation();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [deletions, setDeletions] = useState<string[]>([]);
  const [shared, setShared] = useState<string[]>([]);
  const [verifiers, setVerifiers] = useState<string[]>([]);
  const [result, setResult] = useState<CreatorPreview>();
  const [applicationId, setApplicationId] = useState(() => crypto.randomUUID());
  const excluded = useMemo(() => excludedOperations(items, skipped), [items, skipped]);
  const selected = useMemo(() => items.filter((item) => !excluded.has(item.id)), [items, excluded]);
  const previewVersion = useRef(0);
  const itemName = (id: string) => {
    const item = items.find((entry) => entry.id === id);
    return item ? creatorItemLabel(item, t) : id;
  };
  function select(id: string) {
    previewVersion.current++;
    setSkipped((values) =>
      values.includes(id) ? values.filter((value) => value !== id) : [...values, id],
    );
    setResult(undefined);
    setDeletions([]);
    setVerifiers([]);
    setShared([]);
    setApplicationId(crypto.randomUUID());
  }
  const requested = useRef(false);
  const checkSelection = useCallback(async () => {
    const version = ++previewVersion.current;
    try {
      const next = await preview(selected.map((item) => item.id));
      if (previewVersion.current !== version) return;
      setShared([]);
      setVerifiers([]);
      setDeletions([]);
      setApplicationId(crypto.randomUUID());
      setResult(next);
    } catch {
      // The drawer displays the error and keeps the selected changes available for retry.
    }
  }, [preview, selected]);

  useEffect(() => {
    if (requested.current || pending || !selected.length) return;
    requested.current = true;
    void checkSelection();
  }, [pending, selected.length, checkSelection]);
  const impact = result?.impact;
  const changes = new Map(
    changesSchema
      .catch([])
      .parse(impact?.changes)
      .map((change) => [change.operationId, change]),
  );
  const simulationIssues = z
    .object({
      issues: z.array(
        z.object({
          code: z.string(),
          stepId: z.string().optional(),
          placeholder: z.string().optional(),
        }),
      ),
    })
    .safeParse(impact?.simulation);
  const issueGroups = new Map<string, Set<string>>();
  for (const code of result?.issues ?? []) {
    const message = t(`automationBuilder.condition.issues.${code}`, {
      defaultValue: t(code, { defaultValue: code }),
    });
    const details = issueGroups.get(message) ?? new Set<string>();
    for (const issue of simulationIssues.data?.issues ?? []) {
      if (issue.code !== code) continue;
      const context = [issue.stepId && itemName(issue.stepId), issue.placeholder]
        .filter(Boolean)
        .join(" · ");
      if (context) details.add(context);
    }
    issueGroups.set(message, details);
  }
  const blockers = Array.from(issueGroups, ([message, contexts]) => ({
    message,
    context: [...contexts].join(", "),
  }));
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
  const selection = (
    <ul className="divide-y divide-border">
      {[...items]
        .sort(
          (left, right) =>
            creatorItemPresentation(left).order - creatorItemPresentation(right).order,
        )
        .map((item) => {
          const { icon: Icon, caption } = creatorItemPresentation(item);
          const title = creatorItemLabel(item, t);
          const subtitle = t(caption);
          const change = changes.get(item.id);
          const inherited = excluded.has(item.id) && !skipped.includes(item.id);
          return (
            <li key={item.id}>
              <label className="flex items-center gap-3 px-1 py-3 hover:bg-muted/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-primary">
                <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1">
                  {subtitle !== title && (
                    <span className="block text-xs text-muted-foreground">{subtitle}</span>
                  )}
                  <span className="block break-words text-sm font-medium">{title}</span>
                  {item.operation === "delete" && (
                    <span className="text-xs text-error-700">{t("common.button.delete")}</span>
                  )}
                  {item.rationale && (
                    <span className="block text-xs text-muted-foreground">{item.rationale}</span>
                  )}
                  {!!item.sourceRefs?.length && (
                    <span className="block break-words text-xs text-muted-foreground">
                      {item.sourceRefs.join(", ")}
                    </span>
                  )}
                  {inherited && (
                    <span className="block text-xs text-muted-foreground">
                      {t("liveCreator.dependencySkipped")}
                    </span>
                  )}
                </span>
                <Checkbox
                  aria-label={title}
                  checked={!excluded.has(item.id)}
                  disabled={pending || inherited}
                  onCheckedChange={() => select(item.id)}
                />
              </label>
              {change && <CreatorChanges change={change} />}
            </li>
          );
        })}
    </ul>
  );
  return (
    <div className="space-y-3">
      {result ? (
        <details className="peer/selection group/selection border-b py-2">
          <summary className="flex w-full cursor-pointer list-none items-center gap-1.5 rounded text-sm font-medium hover:text-primary [&::-webkit-details-marker]:hidden">
            <ChevronRight
              className="size-4 transition-transform group-open/selection:rotate-90"
              aria-hidden
            />
            <span>
              {t("liveCreator.selectedCount", { selected: selected.length, total: items.length })}
            </span>
            <span className="ml-auto text-xs font-normal text-primary-700">
              {t("common.button.edit")}
            </span>
          </summary>
          <div className="mt-2">{selection}</div>
        </details>
      ) : (
        selection
      )}
      {result && (
        <ul
          className="peer-open/selection:hidden space-y-1.5 px-1 text-sm text-neutral-700 dark:text-neutral-300 has-[li:nth-child(7)]:max-h-44 overflow-y-auto"
          aria-label={t("courseAuthoring.changeSet.heading")}
        >
          {selected
            .slice()
            .sort(
              (left, right) =>
                creatorItemPresentation(left).order - creatorItemPresentation(right).order,
            )
            .map((item) => {
              const { icon: Icon, caption } = creatorItemPresentation(item);
              return (
                <li key={item.id} className="flex items-baseline gap-2">
                  <Icon
                    aria-hidden
                    className="size-3.5 shrink-0 self-start mt-0.5 text-muted-foreground"
                  />
                  <span className="break-words">{creatorItemLabel(item, t)}</span>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                    {t(caption)}
                  </span>
                </li>
              );
            })}
        </ul>
      )}
      {!result && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs tabular-nums text-muted-foreground">
            {t("liveCreator.selectedCount", { selected: selected.length, total: items.length })}
          </span>
          <Button
            size="sm"
            disabled={pending || !selected.length}
            onClick={() => void checkSelection()}
          >
            {pending && <LoaderCircle aria-hidden className="mr-1 size-4 animate-spin" />}
            {t("liveCreator.preview")}
          </Button>
        </div>
      )}
      {result && (
        <div className="space-y-3">
          {blockers.length > 0 && (
            <section
              role="alert"
              className="flex items-start gap-3 border-l-2 border-amber-400 pl-3"
            >
              <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-amber-700" />
              <div className="min-w-0 space-y-2">
                <h3 className="text-sm font-semibold">{t("liveCreator.blockedHeading")}</h3>
                <ul className="space-y-2 text-sm">
                  {blockers.map(({ message, context }) => (
                    <li key={message}>
                      {message}
                      {context && (
                        <span className="block break-words text-xs text-muted-foreground">
                          {context}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {onRevise && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      onRevise(
                        t("liveCreator.fixBrief") +
                          "\n" +
                          blockers
                            .map(({ message, context }) =>
                              [message, context].filter(Boolean).join(" — "),
                            )
                            .join("\n"),
                      )
                    }
                  >
                    {t("liveCreator.revise")}
                  </Button>
                )}
              </div>
            </section>
          )}
          {impact && <CreatorImpact impact={impact} itemName={itemName} />}
          {sharedTemplates.map((template) => (
            <label
              key={template.templateId}
              className="flex items-start gap-2 py-1.5 text-sm [&_button]:mt-0.5"
            >
              <Checkbox
                checked={shared.includes(template.templateId)}
                disabled={pending}
                onCheckedChange={(checked) =>
                  setShared((current) =>
                    checked === true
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
            <label key={id} className="flex items-start gap-2 py-1.5 text-sm [&_button]:mt-0.5">
              <Checkbox
                checked={deletions.includes(id)}
                disabled={pending}
                onCheckedChange={(checked) =>
                  setDeletions((current) =>
                    checked === true ? [...current, id] : current.filter((value) => value !== id),
                  )
                }
              />
              {t("liveCreator.confirmDeletion", { name: itemName(id) })}
            </label>
          ))}
          {result.verifierIds.map((id) => (
            <label key={id} className="flex items-start gap-2 py-1.5 text-sm [&_button]:mt-0.5">
              <Checkbox
                checked={verifiers.includes(id)}
                disabled={pending}
                onCheckedChange={(checked) =>
                  setVerifiers((current) =>
                    checked === true ? [...current, id] : current.filter((value) => value !== id),
                  )
                }
              />
              {t("liveCreator.confirmVerifier", { name: labelForVerifier?.(id) ?? id })}
            </label>
          ))}
          {blockers.length === 0 && (
            <Button
              className="ml-auto flex"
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
          )}
        </div>
      )}
    </div>
  );
}
