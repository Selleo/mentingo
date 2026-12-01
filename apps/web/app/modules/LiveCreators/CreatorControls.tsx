import { useLocation, useNavigate } from "@remix-run/react";
import { useIsMutating } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { ArrowLeft, CircleAlert, ListChecks, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useApplyLiveCreator } from "~/api/mutations/liveCreators/useApplyLiveCreator";
import { useCreatorCommand } from "~/api/mutations/liveCreators/useCreatorCommand";
import { usePreviewLiveCreator } from "~/api/mutations/liveCreators/usePreviewLiveCreator";
import { sourcesKey } from "~/api/queries/liveCreators/keys";
import { useCreatorSources } from "~/api/queries/liveCreators/useCreatorSources";
import { useCompetencyOptions } from "~/api/queries/useCompetencyOptions";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";
import { AuthoringPendingIndicator } from "~/modules/CourseAuthoring/components/AuthoringPendingIndicator";
import { CourseGenerationInteraction } from "~/modules/CourseAuthoring/components/CourseGenerationInteraction";
import ChatMessage from "~/modules/Courses/Lesson/AiMentorLesson/components/ChatMessage";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { CreatorComposer } from "./CreatorComposer";
import { CreatorDrawer } from "./CreatorDrawer";
import { CreatorHandoffHistory } from "./CreatorHandoffHistory";
import { CreatorReview } from "./CreatorReview";
import { useLiveCreator } from "./liveCreatorContext";

import type { CreatorResearch } from "./CreatorTools";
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
  const location = useLocation();
  const { domain, sessionId, revision } = snapshot;
  const title = t(`liveCreator.workspace.${domain}`);
  const initialFiles = location.state?.sourceFocus === true;
  const [open, setOpen] = useState(
    initialFiles ||
      (!snapshot.turns.length && snapshot.status !== "generating") ||
      snapshot.status === "failed",
  );
  const [toolsOpen, setToolsOpen] = useState(initialFiles);
  useEffect(() => {
    if (!initialFiles) return;
    const entry = window.history.state;
    if (entry?.key !== location.key || entry.usr?.sourceFocus !== true) return;
    // Keep the mounted drawer and its focus. A router navigation revalidates the private session.
    const state = { ...entry.usr };
    delete state.sourceFocus;
    window.history.replaceState({ ...entry, usr: state }, "");
  }, [initialFiles, location.key]);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [text, setText] = useState(() => (snapshot.turns.length ? "" : snapshot.brief));
  const [research, setResearch] = useState<CreatorResearch>({
    enabled: false,
    query: "",
    urls: "",
  });
  const [error, setError] = useState("");
  const [retryingStop, setRetryingStop] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [lastStatus, setLastStatus] = useState(snapshot.status);
  if (lastStatus !== snapshot.status) {
    setLastStatus(snapshot.status);
    if (snapshot.status === "failed") {
      setOpen(true);
      setReviewOpen(false);
    }
  }
  const language = useLanguageStore((state) => state.language);
  const options = useCompetencyOptions({ language }, domain === "competencies");
  const files = useCreatorSources(snapshot);
  const { mutate: send, isPending: sending } = useCreatorCommand(domain, sessionId);
  const { mutateAsync: preview } = usePreviewLiveCreator(domain, sessionId);
  const { mutateAsync: apply } = useApplyLiveCreator(domain, sessionId);
  const changingSources = useIsMutating({ mutationKey: sourcesKey(domain, sessionId) });
  const working = snapshot.status === "generating";
  const busy = editing || reviewBusy || sending || !!changingSources || working;
  const urls = research.urls.split(/\s+/).filter(Boolean);
  const mappingRequired = !!files.data?.some((file) => file.status === "mapping_required");
  const sourceBlocked =
    files.isPending ||
    files.isError ||
    mappingRequired ||
    (research.enabled && (!research.query.trim() || urls.length > 5));
  const pendingRequest = useRef<{
    text: string;
    research: string;
    commandId: string;
    revision: number;
  }>();
  const messageFor = (cause: unknown) =>
    getTranslatedApiErrorMessage(cause, t, t("liveCreator.failed"), {
      allowUntranslatedMessage: false,
    });
  function generate(instruction: string) {
    const prompt = instruction.trim();
    if (busy || sourceBlocked || !prompt) return;
    const sourcePolicy = research.enabled ? { query: research.query.trim(), urls } : undefined;
    const sourceKey = JSON.stringify(sourcePolicy ?? null);
    // Reuse a command id after a transport error. A new accepted turn always gets a new id.
    const previous = pendingRequest.current;
    const request =
      previous?.text === prompt && previous.research === sourceKey
        ? previous
        : { text: prompt, research: sourceKey, commandId: crypto.randomUUID(), revision };
    pendingRequest.current = request;
    setRetryingStop(false);
    setError("");
    send(
      {
        commandId: request.commandId,
        expectedRevision: request.revision,
        type: "generate",
        text: prompt,
        research: sourcePolicy,
      },
      {
        onSuccess: () => {
          pendingRequest.current = undefined;
          setText("");
          setToolsOpen(false);
          setReviewOpen(false);
          setOpen(false);
        },
        onError: (cause) => {
          if (isAxiosError(cause) && cause.response) pendingRequest.current = undefined;
          setError(messageFor(cause));
        },
      },
    );
  }
  function takeControl() {
    setError("");
    send(
      { commandId: crypto.randomUUID(), expectedRevision: revision, type: "stop" },
      {
        onSuccess: () => {
          setOpen(false);
          setReviewOpen(false);
        },
        onError: (cause) => {
          setError(messageFor(cause));
          setRetryingStop(true);
          setOpen(true);
        },
      },
    );
  }
  async function reviewAction<Result>(action: () => Promise<Result>) {
    setError("");
    setReviewBusy(true);
    try {
      return await action();
    } catch (cause) {
      setError(messageFor(cause));
      throw cause;
    } finally {
      setReviewBusy(false);
    }
  }
  const showReview = () => {
    setError("");
    setToolsOpen(false);
    setRetryingStop(false);
    setReviewOpen(true);
    setOpen(true);
  };
  const latestUser = [...snapshot.turns].reverse().find((turn) => turn.role === "user");
  const generationError = (turn: LiveCreatorSnapshot["turns"][number]) =>
    turn.role === "assistant" &&
    ["creator_generation_failed", "creator_worker_interrupted"].includes(turn.text);
  let status = t("liveCreator.draftSaved");
  if (editing) status = t("liveCreator.draftSaving");
  if (working) status = t("liveCreator.writing");
  if (editFailed) status = t("liveCreator.draftSaveFailed");
  const onOpenChange = (opened: boolean) => {
    setOpen(opened);
    if (!opened) setToolsOpen(false);
    if (opened) setReviewOpen(false);
  };
  const showError = error || snapshot.status === "failed";
  const notice = showError && (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-error-200 bg-error-50 p-3 text-sm text-error-800"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      <div>
        <p>{error || t("liveCreator.workspace.turnFailed")}</p>
        {!reviewOpen && (!retryingStop || working) && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-1 h-7 gap-1 px-1 text-error-800"
            disabled={
              retryingStop
                ? sending || editing
                : busy || sourceBlocked || !(text.trim() || latestUser?.text)
            }
            onClick={
              retryingStop ? takeControl : () => generate(text.trim() || latestUser?.text || "")
            }
          >
            <RotateCcw className="size-3" />
            {t("competencies.retry")}
          </Button>
        )}
      </div>
    </div>
  );
  const hasWork =
    Boolean(snapshot.handoffHistory?.length) ||
    snapshot.turns.length > 0 ||
    snapshot.items.length > 0;
  const renderComposer = (compact: boolean) => (
    <CreatorComposer
      compact={compact}
      snapshot={snapshot}
      text={text}
      setText={setText}
      onSubmit={() => generate(text)}
      busy={busy}
      sending={sending}
      sourceBlocked={sourceBlocked}
      status={status}
      toolsOpen={toolsOpen}
      setToolsOpen={setToolsOpen}
      research={research}
      setResearch={setResearch}
    />
  );
  return (
    <CreatorDrawer
      title={title}
      composer={renderComposer(true)}
      status={status}
      working={working}
      canStop={!sending && !editing}
      open={open}
      count={snapshot.items.length}
      onOpenChange={onOpenChange}
      onReview={showReview}
      onTakeControl={takeControl}
    >
      {reviewOpen ? (
        <section
          data-testid="live-creator-review"
          className="mx-auto flex h-full max-w-3xl flex-col px-4 py-3 md:px-6"
        >
          <div className="mb-3 flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("liveCreator.conversation")}
              onClick={() => setReviewOpen(false)}
            >
              <ArrowLeft className="size-4" />
            </Button>
            <h2 className="text-xl font-semibold tracking-tight">{t("liveCreator.review")}</h2>
          </div>
          <div className="min-h-0 flex-1 space-y-3 overflow-auto pb-5">
            {notice}
            <CreatorReview
              key={revision}
              labelForVerifier={(id) =>
                options.data?.people.find((person) => person.id === id)?.name ?? id
              }
              items={snapshot.items}
              pending={busy}
              preview={(operationIds) =>
                reviewAction(() => preview({ expectedRevision: revision, operationIds }))
              }
              apply={(input) =>
                reviewAction(async () => {
                  const result = await apply({ ...input, expectedRevision: revision });
                  navigate(
                    domain === "competencies"
                      ? "/competencies?tab=setup&section=competencies"
                      : "/admin/automations/" + (result.targetId ?? ""),
                    { replace: true },
                  );
                })
              }
            />
          </div>
        </section>
      ) : (
        <div
          data-testid="live-creator-conversation"
          className="flex h-full min-h-0 flex-col px-4 pb-3 pt-1 md:px-6"
        >
          <CourseGenerationInteraction
            hasExistingContent={false}
            hasWork={hasWork}
            activity={null}
            welcome={
              <div className="pb-2 pt-5">
                <div className="mb-3 inline-flex size-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                  <Sparkles className="size-5" />
                </div>
                <h2 className="text-2xl font-semibold tracking-tight text-neutral-950">
                  {t(`liveCreator.workspace.${domain}Welcome`)}
                </h2>
                <p className="mt-2 text-sm leading-6 text-neutral-600">
                  {t(`liveCreator.workspace.${domain}Hint`)}
                </p>
              </div>
            }
            history={
              <div className="space-y-4 pt-3">
                <CreatorHandoffHistory history={snapshot.handoffHistory} />
                {snapshot.turns
                  .filter(
                    (turn) =>
                      !(
                        snapshot.status === "failed" &&
                        generationError(turn) &&
                        turn.id === snapshot.turns.at(-1)?.id
                      ),
                  )
                  .map((turn) => (
                    <ChatMessage
                      key={turn.id}
                      id={turn.id}
                      role={turn.role}
                      content={
                        generationError(turn) ? t("liveCreator.workspace.turnFailed") : turn.text
                      }
                      aiName={title}
                      userName={t("liveCreator.you")}
                    />
                  ))}
                {working && <AuthoringPendingIndicator label={t("liveCreator.writing")} />} {notice}
              </div>
            }
            review={
              snapshot.items.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 rounded-lg"
                  onClick={showReview}
                >
                  <ListChecks className="size-4" />
                  {t("liveCreator.review")} ({snapshot.items.length})
                </Button>
              )
            }
            activityAndQuestions={null}
            composer={renderComposer(false)}
          />
        </div>
      )}
    </CreatorDrawer>
  );
}
