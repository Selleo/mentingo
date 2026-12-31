import { useLocation, useParams, useSearchParams } from "@remix-run/react";
import { useIsMutating } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { CircleAlert, RotateCcw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useCreatorCommand } from "~/api/mutations/liveCreators/useCreatorCommand";
import { sourcesKey } from "~/api/queries/liveCreators/keys";
import { useCreatorSources } from "~/api/queries/liveCreators/useCreatorSources";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { Button } from "~/components/ui/button";

import { CreatorComposer } from "./CreatorComposer";
import { CreatorConversation } from "./CreatorConversation";
import { creatorItemLabel } from "./creatorItemPresentation";
import { CreatorPanel } from "./CreatorPanel";
import { CreatorStarters } from "./CreatorStarters";
import { CreatorThreadBrowser } from "./CreatorThreadBrowser";
import { useCreatorView } from "./creatorViewContext";
import { useLiveCreator } from "./liveCreatorContext";

import type { CreatorSubject } from "./creatorViewContext";
import type { LiveCreatorSnapshot } from "./liveCreator.types";

/** What the button that opened the conversation passes to it. */
type CreatorEntryState = { firstRequest?: { about: CreatorSubject; text: string } };

export function CreatorControls({ onClose }: { onClose?: () => void }) {
  const session = useLiveCreator();
  if (!session) return null;
  return (
    <SessionControls
      snapshot={session.snapshot}
      editing={session.editing}
      editFailed={session.editFailed}
      onClose={onClose}
    />
  );
}

function SessionControls({
  snapshot,
  editing,
  editFailed,
  onClose,
}: {
  snapshot: LiveCreatorSnapshot;
  editing: boolean;
  editFailed: boolean;
  onClose?: () => void;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const { domain, sessionId, revision } = snapshot;
  const title = t(`liveCreator.workspace.${domain}`);
  const { id: targetId } = useParams();
  const initialFiles = location.state?.sourceFocus === true;
  const [firstRequest, setFirstRequest] = useState<CreatorEntryState["firstRequest"]>(() =>
    snapshot.turns.length ? undefined : location.state?.firstRequest,
  );
  const hasEntryState = initialFiles || Boolean(location.state?.firstRequest);
  const lastTurn = snapshot.turns.at(-1);
  const replyId = lastTurn?.role === "assistant" ? lastTurn.id : undefined;
  const needsReply =
    snapshot.status !== "generating" && Boolean(replyId && lastTurn?.kind === "question");
  const { subject, askAbout, suggestion, request: elementRequest, originals } = useCreatorView();
  const [, setSearchParams] = useSearchParams();
  const [toolsOpen, setToolsOpen] = useState(initialFiles);
  useEffect(() => {
    if (!hasEntryState) return;
    const entry = window.history.state;
    if (entry?.key !== location.key || !entry.usr) return;
    // A reload must not repeat what the entry asked for. A router navigation would remount the panel.
    const state = { ...entry.usr };
    delete state.sourceFocus;
    delete state.firstRequest;
    window.history.replaceState({ ...entry, usr: state }, "");
  }, [hasEntryState, location.key]);
  const [text, setText] = useState(() => (snapshot.turns.length ? "" : snapshot.brief));
  const [research, setResearch] = useState(false);
  const [error, setError] = useState("");
  const [retryingStop, setRetryingStop] = useState(false);
  const failed = snapshot.status === "failed";
  const composerArea = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!subject) return;
    composerArea.current?.querySelector("textarea")?.focus();
  }, [subject]);
  useEffect(() => {
    if (!suggestion) return;
    setText((draft) => [draft.trim(), suggestion.text].filter(Boolean).join("\n\n"));
  }, [suggestion]);
  const files = useCreatorSources(snapshot);
  const { mutate: send, isPending: sending } = useCreatorCommand(domain, sessionId);
  const changingSources = useIsMutating({ mutationKey: sourcesKey(domain, sessionId) });
  const working = snapshot.status === "generating";
  const busy = editing || sending || !!changingSources || working;
  const mappingRequired = !!files.data?.some((file) => file.status === "mapping_required");
  const sourceBlocked = files.isPending || files.isError || mappingRequired;
  const pendingRequest = useRef<{
    text: string;
    research: boolean;
    commandId: string;
    revision: number;
  }>();
  const messageFor = (cause: unknown) =>
    getTranslatedApiErrorMessage(cause, t, t("liveCreator.failed"), {
      allowUntranslatedMessage: false,
    });
  /** Sends the composer's text, or a request made on one element, which leaves that text alone. */
  function generate(instruction: string, element?: CreatorSubject) {
    const wording = instruction.trim();
    if (busy || sourceBlocked || !wording) return;
    const about = element ?? subject;
    const prompt = about
      ? t("liveCreator.ask.instruction", { name: about.label, instruction: wording })
      : wording;

    // Reuse a command id after a transport error. A new accepted turn always gets a new id.
    const previous = pendingRequest.current;
    const request =
      previous?.text === prompt && previous.research === research
        ? previous
        : { text: prompt, research, commandId: crypto.randomUUID(), revision };
    pendingRequest.current = request;
    setRetryingStop(false);
    setError("");
    send(
      {
        commandId: request.commandId,
        expectedRevision: request.revision,
        type: "generate",
        text: prompt,
        // An empty selection opts into deriving a topic and links from this message.
        research: request.research ? { query: "", urls: [] } : undefined,
      },
      {
        onSuccess: () => {
          pendingRequest.current = undefined;
          if (!element) {
            setText("");
            askAbout(undefined);
          }
          setToolsOpen(false);
        },
        onError: (cause) => {
          if (isAxiosError(cause) && cause.response) pendingRequest.current = undefined;
          setError(messageFor(cause));
          if (element) placeInComposer(element, wording);
        },
      },
    );
  }
  /** Keeps a request that could not be sent, ready to send again. */
  function placeInComposer(element: CreatorSubject, wording: string) {
    setText((draft) => [draft.trim(), wording].filter(Boolean).join("\n\n"));
    askAbout(element);
  }
  const lastElementRequest = useRef(elementRequest?.nonce);
  useEffect(() => {
    if (!elementRequest || lastElementRequest.current === elementRequest.nonce) return;
    lastElementRequest.current = elementRequest.nonce;
    if (busy || sourceBlocked) placeInComposer(elementRequest.about, elementRequest.text);
    else generate(elementRequest.text, elementRequest.about);
    // Runs once for each request made in the draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elementRequest]);
  const canSendFirst = Boolean(firstRequest) && !busy && !files.isPending;
  const sentFirst = useRef(false);
  useEffect(() => {
    if (!firstRequest || !canSendFirst || sentFirst.current) return;
    sentFirst.current = true;
    if (sourceBlocked) placeInComposer(firstRequest.about, firstRequest.text);
    else generate(firstRequest.text, firstRequest.about);
    setFirstRequest(undefined);
    // Sends the request that opened this conversation, once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSendFirst]);
  function takeControl() {
    setError("");
    send(
      { commandId: crypto.randomUUID(), expectedRevision: revision, type: "stop" },
      {
        onError: (cause) => {
          setError(messageFor(cause));
          setRetryingStop(true);
        },
      },
    );
  }
  const pickStarter = (instruction: string) => {
    setText(instruction);
    composerArea.current?.querySelector("textarea")?.focus();
  };
  const latestUser = [...snapshot.turns].reverse().find((turn) => turn.role === "user");
  let status: string | undefined;
  if (working) {
    const currentItem = snapshot.items.find((item) => item.id === snapshot.activeField?.itemId);
    status = currentItem
      ? t("liveCreator.bar.writing", { name: creatorItemLabel(currentItem, t) })
      : t("courseAuthoring.conversation.working");
  }
  const showError = error || failed;
  const notice = showError && (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-error-200 bg-error-50 p-3 text-sm text-error-800"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      <div>
        <p>{error || t("liveCreator.workspace.turnFailed")}</p>
        {(!retryingStop || working) && (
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
    Boolean(firstRequest) ||
    sending ||
    Boolean(snapshot.handoffHistory?.length) ||
    snapshot.turns.length > 0 ||
    snapshot.items.length > 0;
  const editsExisting = Boolean(targetId && targetId !== "new") || originals.size > 0;
  const close = () =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete("creatorSessionId");
        return next;
      },
      { preventScrollReset: true },
    );
  return (
    <CreatorPanel
      snapshot={snapshot}
      editing={editing}
      title={title}
      status={status}
      problem={editFailed ? t("liveCreator.draftSaveFailed") : undefined}
      needsReply={needsReply}
      onClose={onClose ?? close}
      threads={
        <CreatorThreadBrowser
          domain={domain}
          sessionId={sessionId}
          targetId={targetId === "new" ? undefined : targetId}
          title={title}
        />
      }
      conversation={
        <>
          {!hasWork && (
            <CreatorStarters domain={domain} editing={editsExisting} onPick={pickStarter} />
          )}
          <CreatorConversation snapshot={snapshot} title={title} notice={notice} />
        </>
      }
      composer={
        <div ref={composerArea}>
          {subject && (
            <div className="mb-mds-4 mt-mds-8 flex items-center gap-mds-8 rounded-mds-field-sm bg-primary-50 pl-mds-12 text-xs font-medium text-primary-800">
              <span className="min-w-0 flex-1 truncate">
                {t("liveCreator.ask.subject", { name: subject.label })}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-7 shrink-0"
                aria-label={t("liveCreator.ask.clear")}
                onClick={() => askAbout(undefined)}
              >
                <X aria-hidden className="size-3.5" />
              </Button>
            </div>
          )}
          <CreatorComposer
            snapshot={snapshot}
            text={text}
            setText={setText}
            onSubmit={() => generate(text)}
            needsReply={needsReply}
            onStopGeneration={!sending && !editing ? takeControl : undefined}
            busy={busy}
            sending={sending}
            sourceBlocked={sourceBlocked}
            toolsOpen={toolsOpen}
            setToolsOpen={setToolsOpen}
            research={research}
            setResearch={setResearch}
          />
        </div>
      }
    />
  );
}
