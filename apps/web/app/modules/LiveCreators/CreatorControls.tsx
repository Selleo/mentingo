import { useNavigate } from "@remix-run/react";
import { useIsMutating } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useApplyLiveCreator } from "~/api/mutations/liveCreators/useApplyLiveCreator";
import { useCreatorCommand } from "~/api/mutations/liveCreators/useCreatorCommand";
import { usePreviewLiveCreator } from "~/api/mutations/liveCreators/usePreviewLiveCreator";
import { sourcesKey } from "~/api/queries/liveCreators/keys";
import { useCreatorSources } from "~/api/queries/liveCreators/useCreatorSources";
import { useCompetencyOptions } from "~/api/queries/useCompetencyOptions";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { CreatorReview } from "./CreatorReview";
import { CreatorSources } from "./CreatorSources";
import { useLiveCreator } from "./liveCreatorContext";

import type { LiveCreatorSnapshot } from "./liveCreator.types";

export function CreatorControls() {
  const session = useLiveCreator();
  if (!session) return null;
  return (
    <SessionControls
      snapshot={session.snapshot}
      editing={session.editing}
      editFailed={session.editFailed}
    />
  );
}

function SessionControls({
  snapshot,
  editing,
  editFailed,
}: {
  snapshot: LiveCreatorSnapshot;
  editing: boolean;
  editFailed: boolean;
}) {
  const { t } = useTranslation();

  const navigate = useNavigate();
  const { domain, sessionId, revision } = snapshot;
  const latestTurn = snapshot.turns.at(-1);
  const [text, setText] = useState(() => (snapshot.turns.length ? "" : snapshot.brief));
  const [research, setResearch] = useState(false);
  const [publicTopic, setPublicTopic] = useState("");
  const [urls, setUrls] = useState("");
  const language = useLanguageStore((state) => state.language);
  const options = useCompetencyOptions({ language }, domain === "competencies");
  const files = useCreatorSources(snapshot);
  const [error, setError] = useState("");
  const { mutate: send, isPending: sending } = useCreatorCommand(domain, sessionId);
  const { mutateAsync: preview } = usePreviewLiveCreator(domain, sessionId);
  const { mutateAsync: apply } = useApplyLiveCreator(domain, sessionId);
  const changingSources = useIsMutating({ mutationKey: sourcesKey(domain, sessionId) });
  const [reviewBusy, setReviewBusy] = useState(false);
  function generate() {
    setError("");
    send(
      {
        commandId: crypto.randomUUID(),
        expectedRevision: revision,
        type: "generate",
        text: text.trim(),
        research: research
          ? { query: publicTopic.trim(), urls: urls.split(/\s+/).filter(Boolean) }
          : undefined,
      },
      {
        onSuccess: () => setText(""),
        onError: (cause) =>
          setError(
            getTranslatedApiErrorMessage(cause, t, t("liveCreator.failed"), {
              allowUntranslatedMessage: false,
            }),
          ),
      },
    );
  }
  const busy =
    editing || reviewBusy || sending || !!changingSources || snapshot.status === "generating";
  const canGenerate =
    !busy &&
    (!research || (!!publicTopic.trim() && urls.trim().split(/\s+/).filter(Boolean).length <= 5)) &&
    !!text.trim() &&
    !files.isPending &&
    !files.isError &&
    !files.data?.some((file) => file.status === "mapping_required");
  async function reviewAction<Result>(action: () => Promise<Result>) {
    setError("");
    setReviewBusy(true);
    try {
      return await action();
    } catch (cause) {
      setError(
        getTranslatedApiErrorMessage(cause, t, t("liveCreator.failed"), {
          allowUntranslatedMessage: false,
        }),
      );
      throw cause;
    } finally {
      setReviewBusy(false);
    }
  }
  let statusLabel = "liveCreator.draftSaved";
  if (editing) statusLabel = "liveCreator.draftSaving";
  if (editFailed) statusLabel = "liveCreator.draftSaveFailed";
  return (
    <section
      aria-label={t("liveCreator.open")}
      className="shrink-0 max-h-[45dvh] space-y-3 overflow-y-auto border-y bg-white p-3 sm:px-5"
    >
      <p role="status" className="text-xs font-medium text-neutral-700">
        {t(statusLabel)}
      </p>
      {latestTurn?.role === "assistant" && (
        <p className="whitespace-pre-wrap text-sm" role="status">
          {latestTurn.text}
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canGenerate) generate();
        }}
        className="flex items-end gap-2"
      >
        <Textarea
          className="min-h-10"
          rows={1}
          aria-label={t("liveCreator.prompt")}
          placeholder={t("liveCreator.prompt")}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" disabled={!canGenerate}>
          <Sparkles className="size-4" />
          {t("liveCreator.generate")}
        </Button>
      </form>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <CreatorSources snapshot={snapshot} disabled={busy} />
        {domain === "competencies" && (
          <details className="text-sm">
            <summary className="cursor-pointer py-2">{t("liveCreator.research")}</summary>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={research}
                onChange={(event) => setResearch(event.target.checked)}
              />
              {t("liveCreator.research")}
            </label>
            {research && (
              <div className="space-y-2">
                <label>
                  {t("liveCreator.publicTopic")}
                  <Textarea
                    rows={1}
                    maxLength={1000}
                    value={publicTopic}
                    onChange={(event) => setPublicTopic(event.target.value)}
                  />
                </label>
                <label>
                  {t("liveCreator.urls")}
                  <Textarea
                    rows={2}
                    value={urls}
                    onChange={(event) => setUrls(event.target.value)}
                  />
                </label>
              </div>
            )}
          </details>
        )}
        {!!snapshot.turns.length && (
          <details className="text-sm">
            <summary className="cursor-pointer py-2">{t("liveCreator.conversation")}</summary>
            <ol className="space-y-2">
              {snapshot.turns.map((turn) => (
                <li key={turn.id} className="whitespace-pre-wrap rounded border p-2">
                  <strong>
                    {t(
                      turn.role === "assistant"
                        ? "navigationSideBar.aiAssistant"
                        : "liveCreator.you",
                    )}
                  </strong>
                  <p>{turn.text}</p>
                </li>
              ))}
            </ol>
          </details>
        )}
        {!!snapshot.items.length && (
          <details className="text-sm">
            <summary className="cursor-pointer py-2">
              {t("liveCreator.review")} ({snapshot.items.length})
            </summary>
            <CreatorReview
              labelForVerifier={(id) =>
                options.data?.people.find((person) => person.id === id)?.name ?? id
              }
              key={revision}
              items={snapshot.items}
              pending={busy}
              preview={(operationIds) =>
                reviewAction(() => preview({ expectedRevision: revision, operationIds }))
              }
              apply={(input) =>
                reviewAction(async () => {
                  const result = await apply({ ...input, expectedRevision: revision });
                  const destination =
                    domain === "competencies"
                      ? "/competencies?tab=setup&section=competencies"
                      : "/admin/automations/" + (result.targetId ?? "");
                  navigate(destination, { replace: true });
                })
              }
            />
          </details>
        )}
      </div>
      {snapshot.status === "generating" && (
        <p className="text-sm text-primary-700" role="status">
          {t("liveCreator.writing")}
        </p>
      )}
      {(error || snapshot.status === "failed") && (
        <p role="alert" className="text-sm text-error-700">
          {error || t("liveCreator.failed")}
        </p>
      )}
    </section>
  );
}
