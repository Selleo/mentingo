import { useNavigate, useParams, useSearchParams } from "@remix-run/react";
import { useIsMutating } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";

import { useApplyLiveCreator } from "~/api/mutations/liveCreators/useApplyLiveCreator";
import { usePreviewLiveCreator } from "~/api/mutations/liveCreators/usePreviewLiveCreator";
import { sourcesKey } from "~/api/queries/liveCreators/keys";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";

import { creatorItemLabel } from "./creatorItemPresentation";
import { CreatorReview } from "./CreatorReview";
import { CreatorNamesContext, useCreatorView } from "./creatorViewContext";
import { operationsToApply } from "./liveCreatorDraft";

import type { LiveCreatorSnapshot } from "./liveCreator.types";

/** Opens the final check next to the button, so the draft stays visible behind it. */
export function CreatorApply({
  snapshot,
  editing,
}: {
  snapshot: LiveCreatorSnapshot;
  editing: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { id: targetId } = useParams();
  const { domain, sessionId, revision } = snapshot;
  const { changes, focusItem, suggestInstruction } = useCreatorView();
  const names = useContext(CreatorNamesContext);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const { mutateAsync: preview } = usePreviewLiveCreator(domain, sessionId);
  const { mutateAsync: apply } = useApplyLiveCreator(domain, sessionId);
  const changingSources = useIsMutating({ mutationKey: sourcesKey(domain, sessionId) });
  const isNewAutomation = domain === "automations" && (!targetId || targetId === "new");

  function explainFailure(cause: unknown) {
    if (!isAxiosError(cause) || ![404, 409].includes(cause.response?.status ?? 0)) return;
    const blocked = changes.find(({ id }) => id === cause.response?.data?.operationId);
    return (
      blocked && t("liveCreator.reviewing.itemBlocked", { name: creatorItemLabel(blocked, t) })
    );
  }

  async function attempt(action: () => Promise<void>) {
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(
        getTranslatedApiErrorMessage(cause, t, t("liveCreator.failed"), {
          allowUntranslatedMessage: false,
        }),
      );
      throw cause;
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError("");
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" size="sm" className="h-8" data-testid="live-creator-review-open">
          {t("liveCreator.bar.apply")}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={12}
        collisionPadding={16}
        aria-label={t("liveCreator.review")}
        className="max-h-[var(--radix-popover-content-available-height)] w-[21rem] max-w-[calc(100vw-2rem)] space-y-mds-12 overflow-y-auto rounded-mds-card border-mds-border bg-mds-bg-surface p-mds-16"
      >
        {error && (
          <p role="alert" className="text-sm leading-5 text-error-800">
            {error}
          </p>
        )}
        <CreatorReview
          key={revision}
          items={changes}
          operationIds={operationsToApply(changes, snapshot.items)}
          names={names}
          pending={editing || changingSources > 0}
          applyNote={t(
            `liveCreator.reviewing.applyNote.${isNewAutomation ? "newAutomation" : domain}`,
          )}
          onShow={(id) => {
            setOpen(false);
            focusItem(id);
          }}
          onRevise={(instruction) => {
            setOpen(false);
            suggestInstruction(instruction);
          }}
          explainFailure={explainFailure}
          preview={(operationIds) => {
            setError("");
            return preview({ expectedRevision: revision, operationIds });
          }}
          apply={(input) =>
            attempt(async () => {
              const result = await apply({ ...input, expectedRevision: revision });
              navigate(
                domain === "competencies"
                  ? `/competencies?tab=${searchParams.get("tab") ?? "catalog"}`
                  : "/admin/automations/" + (result.targetId ?? ""),
                { replace: true },
              );
            })
          }
        />
      </PopoverContent>
    </Popover>
  );
}
