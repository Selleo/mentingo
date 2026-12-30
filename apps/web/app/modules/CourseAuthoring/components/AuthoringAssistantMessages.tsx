/** Renders the assistant transcript from durable parts in event order. */
import { getUiMessageText } from "@repo/shared";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileText,
  Globe,
  ListChecks,
  LoaderCircle,
  MessageCircleQuestion,
  Pencil,
  RotateCcw,
  Telescope,
} from "lucide-react";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Markdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { cn } from "~/lib/utils";
import { PersonMessageText } from "~/modules/AiPeople/PersonMessageText";
import { useMentionMarkdown } from "~/modules/AiPeople/useMentionMarkdown";
import ChatMessage from "~/modules/Courses/Lesson/AiMentorLesson/components/ChatMessage";
import { variants } from "~/modules/Courses/Lesson/AiMentorLesson/components/variants";

import { projectAuthoringTimeline } from "../authoringConversation";
import { compactLinkSeparators, extractTrailingSources } from "../authoringSources";
import {
  AUTHORING_ARTIFACT_KIND,
  AUTHORING_PART_KIND,
  AUTHORING_PART_STATUS,
  AUTHORING_TOOL_STATUS,
} from "../courseAuthoring.constants";
import { compactSourceReadActivity } from "../sourceReadActivity";

import { AuthoringToolHistory } from "./AuthoringActivityRail";
import { AuthoringCollapsibleSection } from "./AuthoringCollapsibleSection";
import { AuthoringImageHistory, AuthoringImageLookup } from "./AuthoringImageLookup";
import { AuthoringPendingIndicator } from "./AuthoringPendingIndicator";
import { AuthoringPlanStepList } from "./AuthoringPlanStepList";
import { AuthoringMarkdownLink, AuthoringSourceChipRow } from "./AuthoringSourceCitation";

import type { AuthoringChatMessage } from "../authoringChatTransport";
import type { AuthoringTimelineDecoration } from "../authoringConversation";
import type { QuestionView, SourceView } from "../courseAuthoring.types";

type PendingTask = { taskId: string; requestId: string; phaseLabel?: string };
type PlanView = {
  id: string;
  requestId: string;
  taskId: string | null;
  partId: string | null;
  firstSequence?: number;
  message: string;
  planSteps: string[];
};
type TaskActivity = {
  taskId: string;
  requestId: string;
  sequence?: number;
  toolsIncluded?: boolean;
  content: ReactNode;
};
type ProposalGroup = {
  taskId: string;
  requestId: string;
  proposalIds: string[];
  content: ReactNode;
};

type Props = {
  chatMessages: AuthoringChatMessage[];
  pendingTasks?: PendingTask[];
  taskActivities?: TaskActivity[];
  taskLabels?: Record<string, string>;
  plans?: PlanView[];
  previewByPartId?: ReadonlyMap<string, ReactNode>;
  proposalById?: Record<string, ReactNode>;
  proposalGroups?: ProposalGroup[];
  sources?: SourceView[];
  questionsByRequest?: Record<string, QuestionView[]>;
  onAnswerQuestion?: (question: QuestionView, answer: string) => Promise<void>;
  chatError?: Error;
  onRetryChat?: () => void;
};

type ChatPart = AuthoringChatMessage["parts"][number];
type PartMarker = Extract<ChatPart, { type: "data-authoringPart" }>;

const isPartMarker = (part: ChatPart): part is PartMarker => part.type === "data-authoringPart";

const CHOICE_SHORTCUTS = ["A", "B", "C"];
const OTHER_SHORTCUT = "D";

const isTypingTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

const AuthoringQuestionCard = ({
  question,
  onAnswer,
  hidePrompt = false,
  header,
  shortcuts = false,
}: {
  question: QuestionView;
  onAnswer?: (question: QuestionView, answer: string) => Promise<void>;
  hidePrompt?: boolean;
  header?: ReactNode;
  shortcuts?: boolean;
}) => {
  const { t } = useTranslation();
  const [answerText, setAnswerText] = useState("");
  const [localAnswer, setLocalAnswer] = useState<string | null>(null);
  const [submittingAnswer, setSubmittingAnswer] = useState<string | null>(null);
  const [otherSelected, setOtherSelected] = useState(false);
  const otherInputRef = useRef<HTMLTextAreaElement>(null);
  const shortcutRef = useRef<(key: string) => boolean>(() => false);
  const submitting = submittingAnswer !== null;
  const resolvedAnswer = question.answer ?? localAnswer;
  const resolved = question.archived || question.answered || resolvedAnswer !== null;
  const capability = question.capability !== null;
  const choices = question.choices.slice(0, 3);
  const shortcutsEnabled = shortcuts && !resolved && !capability && choices.length > 0;
  let resolvedLabel = t("courseAuthoring.conversation.questionAnswered");
  if (question.capability === "deep_research") {
    resolvedLabel =
      resolvedAnswer === "allow"
        ? t("courseAuthoring.conversation.deepResearchAllowed")
        : t("courseAuthoring.conversation.deepResearchDenied");
  } else if (capability) {
    resolvedLabel =
      resolvedAnswer === "allow"
        ? t("courseAuthoring.conversation.capabilityAllowed")
        : t("courseAuthoring.conversation.capabilityDenied");
  }

  const submit = async (answer: string) => {
    if (!answer || submitting || resolved || !onAnswer) return;
    setSubmittingAnswer(answer);
    try {
      await onAnswer(question, answer);
      setLocalAnswer(answer);
    } catch {
      // The owning session has already reported the durable command error.
    } finally {
      setSubmittingAnswer(null);
    }
  };

  shortcutRef.current = (key: string) => {
    const choice = choices[CHOICE_SHORTCUTS.indexOf(key)];
    if (choice) {
      void submit(choice);
      return true;
    }
    if (key === OTHER_SHORTCUT) {
      setOtherSelected(true);
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (!shortcutsEnabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      if (shortcutRef.current(event.key.toUpperCase())) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [shortcutsEnabled]);

  useEffect(() => {
    if (otherSelected) otherInputRef.current?.focus();
  }, [otherSelected]);

  let prompt = question.prompt;
  if (question.capability === "deep_research") {
    prompt = t("courseAuthoring.conversation.deepResearchPrompt");
  } else if (question.capability === "web_search") {
    prompt = t("courseAuthoring.conversation.webSearchPrompt");
  }

  if (question.imageLookup) {
    const lookup = question.imageLookup;
    if (question.archived && "query" in lookup && lookup.gallery?.length) {
      return (
        <div className="space-y-2 text-sm">
          {header}
          <AuthoringImageHistory images={lookup.gallery} />
        </div>
      );
    }
    let imageAction = t("courseAuthoring.images.selectedImage");
    if (resolvedAnswer === "skip") imageAction = t("courseAuthoring.images.skippedImage");
    else if ("query" in lookup && lookup.confirmSearch) imageAction = lookup.query;
    return (
      <div className="space-y-2 text-sm">
        {header}
        {resolved ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-neutral-600">
            <Check aria-hidden className="size-3.5 shrink-0 text-success-700" />
            {imageAction}
          </span>
        ) : (
          <AuthoringImageLookup
            key={question.id}
            prompt={hidePrompt ? undefined : prompt}
            lookup={question.imageLookup}
            requestId={question.requestId}
            disabled={submitting || !onAnswer}
            submit={submit}
          />
        )}
      </div>
    );
  }

  if (capability) {
    const CapabilityIcon = question.capability === "deep_research" ? Telescope : Globe;
    return (
      <div
        className="flex max-w-xl flex-wrap items-center gap-x-2 gap-y-1.5 text-sm"
        data-testid={`course-authoring-question-${question.id}`}
      >
        {!resolved && (
          <span className="inline-flex items-center gap-1.5 font-medium text-neutral-800">
            <CapabilityIcon className="size-4 shrink-0 text-primary-700" aria-hidden="true" />
            {prompt}
          </span>
        )}
        {resolved ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-neutral-600" role="status">
            <Check className="size-3.5 shrink-0 text-success-700" aria-hidden="true" />
            {resolvedLabel}
          </span>
        ) : (
          <div className="inline-flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="h-7 border-primary-300 bg-primary-50 px-2.5 font-medium text-primary-800 hover:border-primary-500 hover:bg-primary-100"
              disabled={submitting || !onAnswer}
              onClick={() => void submit("allow")}
            >
              {submittingAnswer === "allow" && (
                <LoaderCircle className="mr-1 size-3 motion-safe:animate-spin" aria-hidden="true" />
              )}
              {t("courseAuthoring.conversation.allow")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="h-7 border-neutral-300 bg-white px-2.5 text-neutral-700 hover:border-neutral-500 hover:bg-neutral-100"
              disabled={submitting || !onAnswer}
              onClick={() => void submit("deny")}
            >
              {t("courseAuthoring.conversation.deny")}
            </Button>
          </div>
        )}
      </div>
    );
  }

  if (resolved) {
    return (
      <div
        className="w-full max-w-xl rounded-xl border border-neutral-200 bg-neutral-50/70 px-3.5 py-2.5 text-sm"
        data-testid={`course-authoring-question-${question.id}`}
      >
        {header && <div className="-mr-1.5 mb-1 flex justify-end">{header}</div>}
        {!hidePrompt && <p className="text-xs text-neutral-500">{prompt}</p>}
        <div
          className={cn("flex items-start gap-2 text-neutral-900", !hidePrompt && "mt-0.5")}
          role="status"
        >
          <Check className="mt-0.5 size-3.5 shrink-0 text-success-700" aria-hidden="true" />
          <p className="min-w-0 flex-1 whitespace-pre-wrap break-words leading-5">
            {resolvedAnswer ?? resolvedLabel}
          </p>
        </div>
      </div>
    );
  }

  const answerForm = (
    <form
      className="rounded-xl border border-neutral-300 bg-white p-2 transition-colors focus-within:border-primary-500"
      onSubmit={(event) => {
        event.preventDefault();
        void submit(answerText.trim());
      }}
    >
      <Textarea
        ref={otherInputRef}
        rows={2}
        className="min-h-[44px] resize-none border-0 bg-transparent p-1.5"
        value={answerText}
        aria-label={t("courseAuthoring.activityRail.yourAnswer")}
        placeholder={t("courseAuthoring.activityRail.yourAnswer")}
        disabled={submitting || !onAnswer}
        onChange={(event) => setAnswerText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && choices.length > 0) {
            setOtherSelected(false);
            return;
          }
          if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          void submit(answerText.trim());
        }}
      />
      <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
        <span className="hidden text-[11px] text-neutral-500 sm:inline">
          {t("courseAuthoring.conversation.questionSubmitHint")}
        </span>
        <Button
          type="submit"
          size="sm"
          className="ml-auto h-8 shrink-0 gap-1.5"
          disabled={submitting || !answerText.trim() || !onAnswer}
        >
          {submitting && (
            <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
          )}
          {t("courseAuthoring.conversation.answer")}
        </Button>
      </div>
    </form>
  );

  return (
    <div
      className="w-full max-w-xl overflow-hidden rounded-2xl border border-primary-200 bg-white text-sm shadow-sm"
      data-testid={`course-authoring-question-${question.id}`}
    >
      <div className="flex min-h-10 items-center gap-2 border-b border-primary-100 bg-primary-50/70 px-4 py-1.5">
        <MessageCircleQuestion className="size-4 shrink-0 text-primary-700" aria-hidden="true" />
        <span className="text-xs font-semibold text-primary-800">
          {t("courseAuthoring.conversation.questionNeedsInput")}
        </span>
        {header && <div className="ml-auto">{header}</div>}
      </div>
      <div className="space-y-4 p-4">
        {!hidePrompt && (
          <p className="text-base font-semibold leading-6 text-neutral-950">{prompt}</p>
        )}
        {choices.length > 0 ? (
          <div className="space-y-2" role="group" aria-label={prompt}>
            {choices.map((choice, index) => (
              <Button
                key={choice}
                type="button"
                variant="outline"
                className={cn(
                  "group h-auto min-h-12 w-full justify-start gap-3 whitespace-normal border-neutral-200 bg-white px-3 py-2.5 text-left font-normal text-neutral-800 hover:border-primary-400 hover:bg-primary-50 hover:text-neutral-950 hover:opacity-100",
                  submittingAnswer === choice && "border-primary-500 bg-primary-50",
                )}
                disabled={submitting || !onAnswer}
                onClick={() => void submit(choice)}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-neutral-200 bg-neutral-50 text-[11px] font-semibold text-neutral-600 transition-colors group-hover:border-primary-300 group-hover:bg-white group-hover:text-primary-700">
                  {CHOICE_SHORTCUTS[index]}.
                </span>
                <span className="min-w-0 flex-1 break-words leading-5">{choice}</span>
                {submittingAnswer === choice ? (
                  <LoaderCircle
                    className="size-4 shrink-0 text-primary-600 motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <ArrowRight
                    className="size-4 shrink-0 text-neutral-300 transition-colors group-hover:text-primary-600"
                    aria-hidden="true"
                  />
                )}
              </Button>
            ))}
            <Button
              type="button"
              variant="outline"
              className={cn(
                "group h-auto min-h-12 w-full justify-start gap-3 border-dashed border-neutral-300 bg-white px-3 py-2.5 text-left font-normal text-neutral-600 hover:border-primary-400 hover:bg-primary-50 hover:text-neutral-900",
                otherSelected && "border-solid border-primary-400 bg-primary-50 text-primary-800",
              )}
              disabled={submitting || !onAnswer}
              aria-expanded={otherSelected}
              onClick={() => setOtherSelected(true)}
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md border border-neutral-200 bg-neutral-50 text-[11px] font-semibold text-neutral-600 transition-colors group-hover:border-primary-300 group-hover:bg-white group-hover:text-primary-700">
                {OTHER_SHORTCUT}.
              </span>
              <span className="flex-1">{t("courseAuthoring.conversation.questionOther")}</span>
              <Pencil className="size-3.5 shrink-0" aria-hidden="true" />
            </Button>
            {otherSelected && answerForm}
          </div>
        ) : (
          answerForm
        )}
        {shortcutsEnabled && (
          <p className="hidden text-[11px] text-neutral-500 sm:block">
            {t("courseAuthoring.conversation.questionShortcutHint")}
          </p>
        )}
      </div>
    </div>
  );
};

const authoringQuestionKey = (question: QuestionView) =>
  `assistant-question-${question.taskId}-${question.revision}`;

const AuthoringPlanSteps = ({
  planId,
  steps,
  defaultOpen,
}: {
  planId: string;
  steps: string[];
  defaultOpen?: boolean;
}) => {
  const { t } = useTranslation();
  return (
    <AuthoringCollapsibleSection
      title={t("courseAuthoring.activityRail.plan")}
      icon={<ListChecks className="size-3.5 text-primary-700" />}
      summary={t("courseAuthoring.activityRail.planStepCount", { count: steps.length })}
      defaultOpen={defaultOpen}
      testId={`course-authoring-plan-${planId}`}
    >
      <AuthoringPlanStepList steps={steps} />
    </AuthoringCollapsibleSection>
  );
};

const authoringMarkdownComponents = {
  ...variants,
  a: AuthoringMarkdownLink,
} as Components;

/** Indents follow-up assistant content under the previous avatar instead of repeating it. */
const AssistantContinuation = ({
  children,
  testId,
  contentTestId,
}: {
  children: ReactNode;
  testId?: string;
  contentTestId?: string;
}) => (
  <div className="flex max-w-full gap-3" data-testid={testId}>
    <div className="w-10 shrink-0" aria-hidden="true" />
    <div
      className="min-w-0 max-w-[90%] break-words text-sm leading-relaxed text-gray-800"
      data-testid={contentTestId}
    >
      {children}
    </div>
  </div>
);

const AssistantChatMessage = ({
  message,
  aiName,
  requestId,
  taskLabels,
  previewByPartId,
  proposalById,
  questions,
  onAnswerQuestion,
  testIdSuffix,
  continuation = false,
}: {
  message: AuthoringChatMessage;
  aiName: string;
  requestId: string;
  taskLabels: Record<string, string>;
  previewByPartId?: ReadonlyMap<string, ReactNode>;
  proposalById?: Record<string, ReactNode>;
  questions: QuestionView[];
  onAnswerQuestion?: (question: QuestionView, answer: string) => Promise<void>;
  testIdSuffix?: string;
  continuation?: boolean;
}) => {
  const mentionMarkdown = useMentionMarkdown();
  const renderedQuestionIds = new Set<string>();
  const repeatedQuestionTextIds = new Set<string>();
  const repeatedQuestionIds = new Set<string>();
  const latestTextByTask = new Map<string, PartMarker>();
  message.parts.forEach((part) => {
    if (isPartMarker(part) && part.data.partKind === AUTHORING_PART_KIND.TEXT && part.data.taskId) {
      latestTextByTask.set(part.data.taskId, part);
    }
  });
  message.parts.forEach((part) => {
    if (
      !isPartMarker(part) ||
      part.data.partKind !== AUTHORING_PART_KIND.QUESTION ||
      part.data.artifact?.artifactKind !== AUTHORING_ARTIFACT_KIND.QUESTION
    ) {
      return;
    }
    const question = questions.find((entry) => entry.id === part.data.artifact?.artifactId);
    const precedingText = question?.taskId ? latestTextByTask.get(question.taskId) : undefined;
    if (question && precedingText?.data.text?.trim() === question.prompt.trim()) {
      repeatedQuestionIds.add(question.id);
      repeatedQuestionTextIds.add(precedingText.data.partId);
    }
  });

  const baseTestId = `course-authoring-assistant-${requestId}${testIdSuffix ?? ""}`;
  const baseContentTestId = `course-authoring-assistant-content-${requestId}${testIdSuffix ?? ""}`;
  // Keep the transcript order. A reply, question or proposal ends the current run.
  const groups: PartMarker[][] = [];
  for (const part of compactSourceReadActivity(message.parts, (entry) =>
    isPartMarker(entry) ? entry.data : undefined,
  )) {
    if (!isPartMarker(part)) continue;
    const previous = groups.at(-1);
    if (
      part.data.partKind === AUTHORING_PART_KIND.TOOL &&
      previous?.[0]?.data.partKind === AUTHORING_PART_KIND.TOOL
    ) {
      previous.push(part);
    } else {
      groups.push([part]);
    }
  }
  const contentNode = (
    <div className="space-y-2">
      {groups.map((group) => {
        const part = group[0];
        if (!part) return null;
        let partNode: ReactNode = null;
        if (part.data.partKind === AUTHORING_PART_KIND.TEXT && part.data.text) {
          const preview = previewByPartId?.get(part.data.partId);
          if (preview) return <Fragment key={part.data.partId}>{preview}</Fragment>;
          const isActiveProgress =
            (part.data.status === AUTHORING_PART_STATUS.STREAMING ||
              part.data.status === AUTHORING_PART_STATUS.STARTED) &&
            !repeatedQuestionTextIds.has(part.data.partId);
          const isFailedProgress = part.data.status === AUTHORING_PART_STATUS.FAILED;
          const { text, sources } =
            isActiveProgress || isFailedProgress
              ? { text: part.data.text, sources: [] }
              : extractTrailingSources(compactLinkSeparators(part.data.text));
          partNode = (
            <div
              className={
                isActiveProgress || isFailedProgress
                  ? "text-sm text-muted-foreground"
                  : "text-foreground"
              }
              data-testid={isActiveProgress ? "authoring-progress-part" : undefined}
            >
              <div className={isActiveProgress ? "loading-text-shimmer" : undefined}>
                <Markdown
                  components={authoringMarkdownComponents}
                  remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: false }]]}
                  rehypePlugins={[mentionMarkdown, rehypeKatex]}
                >
                  {text}
                </Markdown>
              </div>
              <AuthoringSourceChipRow sources={sources} />
            </div>
          );
        }
        if (part.data.partKind === AUTHORING_PART_KIND.TOOL) {
          partNode = (
            <AuthoringToolHistory
              entries={group.flatMap(({ data }) =>
                data.tool
                  ? [
                      {
                        tool: data.tool,
                        taskLabel: data.taskId ? taskLabels[data.taskId] : undefined,
                      },
                    ]
                  : [],
              )}
            />
          );
        }
        if (
          part.data.partKind === AUTHORING_PART_KIND.PROPOSAL &&
          part.data.artifact?.artifactKind === AUTHORING_ARTIFACT_KIND.PROPOSAL
        ) {
          const proposal = proposalById?.[part.data.artifact.artifactId];
          if (proposal) partNode = <div>{proposal}</div>;
        }
        if (
          part.data.partKind === AUTHORING_PART_KIND.QUESTION &&
          part.data.artifact?.artifactKind === AUTHORING_ARTIFACT_KIND.QUESTION
        ) {
          const question = questions.find((entry) => entry.id === part.data.artifact?.artifactId);
          if (question && !renderedQuestionIds.has(question.id)) {
            renderedQuestionIds.add(question.id);
            partNode = (
              <AuthoringQuestionCard
                question={question}
                onAnswer={onAnswerQuestion}
                hidePrompt={repeatedQuestionIds.has(question.id)}
                key={authoringQuestionKey(question)}
              />
            );
          }
        }
        return partNode && <Fragment key={part.data.partId}>{partNode}</Fragment>;
      })}
    </div>
  );

  if (continuation) {
    return (
      <AssistantContinuation testId={baseTestId} contentTestId={baseContentTestId}>
        {contentNode}
      </AssistantContinuation>
    );
  }

  return (
    <ChatMessage
      id={`${message.id}${testIdSuffix ?? ""}`}
      role={"assistant" as const}
      content=""
      contentNode={contentNode}
      aiName={aiName}
      testId={baseTestId}
      contentTestId={baseContentTestId}
    />
  );
};

const CHAT_ERROR_KIND = {
  UNAVAILABLE: "unavailable",
  NETWORK: "network",
  GENERIC: "generic",
} as const;

const chatErrorKind = (error: Error) => {
  const status =
    (error as { status?: number; response?: { status?: number } }).response?.status ??
    (error as { status?: number }).status ??
    Number(/status code (\d{3})/i.exec(error.message)?.[1]);
  if (status >= 500) return CHAT_ERROR_KIND.UNAVAILABLE;
  if (/network|failed to fetch|timeout/i.test(error.message)) return CHAT_ERROR_KIND.NETWORK;
  return CHAT_ERROR_KIND.GENERIC;
};

const ChatErrorNotice = ({ error, onRetry }: { error: Error; onRetry?: () => void }) => {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      title={error.message}
      className="ml-[52px] flex max-w-xl items-center gap-3 rounded-mds-card border border-mds-border bg-mds-bg-surface px-3 py-2.5 shadow-sm"
      data-testid="course-authoring-chat-error"
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-error-50 text-error-600">
        <CircleAlert className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-neutral-900">
          {t("courseAuthoring.conversation.requestFailedTitle")}
        </p>
        <p className="text-xs text-neutral-500">
          {t(`courseAuthoring.conversation.requestFailed.${chatErrorKind(error)}`)}
        </p>
      </div>
      {onRetry && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 shrink-0 gap-1.5 rounded-lg px-2.5 text-primary-700 hover:bg-primary-50"
          onClick={onRetry}
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          {t("courseAuthoring.conversation.retry")}
        </Button>
      )}
    </div>
  );
};

export const AuthoringAssistantMessages = ({
  chatMessages,
  pendingTasks = [],
  taskActivities = [],
  taskLabels = {},
  plans = [],
  previewByPartId,
  proposalById = {},
  proposalGroups = [],
  sources = [],
  questionsByRequest = {},
  onAnswerQuestion,
  chatError,
  onRetryChat,
}: Props) => {
  const { t } = useTranslation();
  const [pendingQuestionIndex, setPendingQuestionIndex] = useState(0);
  const pendingQuestions = Object.values(questionsByRequest)
    .flat()
    .filter(
      (question) => !question.archived && !question.answered && typeof question.answer !== "string",
    );
  const activePendingIndex = Math.min(
    pendingQuestionIndex,
    Math.max(0, pendingQuestions.length - 1),
  );
  const activePendingQuestion = pendingQuestions[activePendingIndex];
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const renderedAttachmentSourceIds = new Set<string>();
  const requestAttachmentChips = (message: AuthoringChatMessage) => {
    const sourceIds = message.metadata?.sourceVersionIds ?? [];
    const attachedSources = sourceIds.flatMap((sourceId) => {
      if (renderedAttachmentSourceIds.has(sourceId)) return [];
      renderedAttachmentSourceIds.add(sourceId);
      const source = sourceById.get(sourceId);
      return source ? [source] : [];
    });
    if (attachedSources.length === 0) return null;
    return (
      <div
        className="flex flex-wrap justify-end gap-2"
        data-testid="course-authoring-message-attachments"
      >
        {attachedSources.map((source) => (
          <span
            key={source.id}
            className="inline-flex max-w-sm items-center gap-2 rounded-mds-card border border-mds-border bg-mds-bg-surface px-2.5 py-2 text-left text-xs text-foreground shadow-sm"
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-50 text-primary-700">
              <FileText className="size-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block max-w-52 truncate font-medium" title={source.name}>
                {source.name}
              </span>
            </span>
          </span>
        ))}
      </div>
    );
  };

  const activeToolTaskIds = new Set(
    chatMessages.flatMap((message) =>
      message.role === "assistant"
        ? message.parts.flatMap((part) =>
            isPartMarker(part) &&
            part.data.partKind === AUTHORING_PART_KIND.TOOL &&
            part.data.tool?.status === AUTHORING_TOOL_STATUS.STARTED &&
            part.data.taskId
              ? [part.data.taskId]
              : [],
          )
        : [],
    ),
  );
  const visiblePlans = plans.filter((plan) => plan.planSteps.length > 0);
  const latestPlanId = visiblePlans.at(-1)?.id;
  const timelineDecorations: AuthoringTimelineDecoration<ReactNode>[] = [
    ...visiblePlans.map((plan) => ({
      id: `plan-${plan.id}`,
      requestId: plan.requestId,
      kind: "plan" as const,
      taskId: plan.taskId,
      partId: plan.partId,
      sequence: plan.firstSequence,
      value: (
        <AuthoringPlanSteps
          planId={plan.id}
          steps={plan.planSteps.slice(0, 6)}
          defaultOpen={plan.id === latestPlanId}
        />
      ),
    })),
    ...Object.entries(questionsByRequest).flatMap(([requestId, questions]) =>
      questions
        .filter(
          (question) =>
            question.archived || question.answered || typeof question.answer === "string",
        )
        .map((question) => ({
          id: `question-${question.id}-${question.revision}`,
          requestId,
          kind: "question" as const,
          taskId: question.taskId,
          artifactIds: [question.id],
          value: (
            <AuthoringQuestionCard
              question={question}
              onAnswer={onAnswerQuestion}
              key={authoringQuestionKey(question)}
            />
          ),
        })),
    ),
    ...taskActivities.map((activity) => ({
      id: `activity-${activity.taskId}`,
      requestId: activity.requestId,
      kind: "activity" as const,
      taskId: activity.taskId,
      sequence: activity.sequence,
      value: activity.content,
    })),
    ...proposalGroups.map((group) => ({
      id: `proposal-group-${group.proposalIds[0] ?? group.taskId}`,
      requestId: group.requestId,
      kind: "proposalGroup" as const,
      taskId: group.taskId,
      artifactIds: group.proposalIds,
      value: group.content,
    })),
    ...pendingTasks
      .filter((task) => !activeToolTaskIds.has(task.taskId))
      .map((task) => ({
        id: `pending-${task.taskId}`,
        requestId: task.requestId,
        kind: "pending" as const,
        taskId: task.taskId,
        value: (
          <AuthoringPendingIndicator
            label={task.phaseLabel ?? t("courseAuthoring.conversation.working")}
          />
        ),
      })),
  ];
  const timeline = projectAuthoringTimeline(chatMessages, timelineDecorations);
  if (timeline.length === 0 && pendingQuestions.length === 0 && !chatError) return null;

  const aiName = t("courseAuthoring.conversation.assistant");
  const groupedToolRequestIds = new Set(
    taskActivities
      .filter((activity) => activity.toolsIncluded)
      .map((activity) => activity.requestId),
  );
  let lastRenderedRole: "user" | "assistant" | null = null;
  const assistantBlockCountByRequest = new Map<string, number>();
  const renderAssistantBlock = (key: string, content: ReactNode) => {
    const continuation = lastRenderedRole === "assistant";
    lastRenderedRole = "assistant";
    if (continuation) return <AssistantContinuation key={key}>{content}</AssistantContinuation>;
    return (
      <ChatMessage
        key={key}
        id={key}
        role={"assistant" as const}
        aiName={aiName}
        contentNode={content}
      />
    );
  };
  const hasVisiblePart = (part: ChatPart, requestId: string) => {
    if (!isPartMarker(part)) return false;
    if (part.data.partKind === AUTHORING_PART_KIND.TEXT) return Boolean(part.data.text?.trim());
    if (part.data.partKind === AUTHORING_PART_KIND.TOOL)
      return part.data.tool !== null && !groupedToolRequestIds.has(requestId);
    if (part.data.partKind === AUTHORING_PART_KIND.QUESTION) {
      return (
        part.data.artifact?.artifactKind === AUTHORING_ARTIFACT_KIND.QUESTION &&
        (questionsByRequest[requestId] ?? []).some(
          (question) =>
            question.id === part.data.artifact?.artifactId &&
            (question.archived || question.answered || typeof question.answer === "string"),
        )
      );
    }
    return (
      part.data.artifact?.artifactKind === AUTHORING_ARTIFACT_KIND.PROPOSAL &&
      Boolean(proposalById[part.data.artifact.artifactId])
    );
  };
  const nextAssistantSuffix = (requestId: string) => {
    const count = assistantBlockCountByRequest.get(requestId) ?? 0;
    assistantBlockCountByRequest.set(requestId, count + 1);
    return count === 0 ? undefined : `-continuation-${count + 1}`;
  };

  const sections: Array<{ requestId: string; items: typeof timeline }> = [];
  timeline.forEach((item) => {
    const lastSection = sections.at(-1);
    if (lastSection?.requestId === item.requestId) {
      lastSection.items.push(item);
    } else {
      sections.push({ requestId: item.requestId, items: [item] });
    }
  });

  const renderSection = (items: typeof timeline): ReactNode[] => {
    const nodes: ReactNode[] = [];
    let index = 0;
    while (index < items.length) {
      const item = items[index];
      if (item.kind === "request") {
        lastRenderedRole = "user";
        nodes.push(
          <ChatMessage
            key={item.id}
            id={item.id}
            role={"user" as const}
            contentNodeOwnsSurface
            contentNode={
              <div className="flex flex-col items-end gap-2">
                <div className="w-fit max-w-full rounded-xl bg-primary-100 px-4 py-2 text-sm leading-relaxed text-foreground">
                  <PersonMessageText text={getUiMessageText(item.message)} />
                </div>
                {requestAttachmentChips(item.message)}
              </div>
            }
            userName={t("courseAuthoring.conversation.you")}
            testId={`course-authoring-request-${item.requestId}`}
            contentTestId={`course-authoring-request-content-${item.requestId}`}
          />,
        );
        index += 1;
        continue;
      }

      if (item.kind === "part") {
        const chunk = [item];
        let nextIndex = index + 1;
        while (nextIndex < items.length) {
          const next = items[nextIndex];
          if (next.kind !== "part" || next.requestId !== item.requestId) {
            break;
          }
          chunk.push(next);
          nextIndex += 1;
        }
        const visibleParts = chunk
          .map((entry) => entry.part)
          .filter((part) => hasVisiblePart(part, item.requestId));
        if (visibleParts.length > 0) {
          const suffix = nextAssistantSuffix(item.requestId);
          nodes.push(
            <AssistantChatMessage
              key={`${item.message.id}-${item.id}`}
              message={{ ...item.message, parts: visibleParts }}
              aiName={aiName}
              taskLabels={taskLabels}
              continuation={lastRenderedRole === "assistant"}
              requestId={item.requestId}
              previewByPartId={previewByPartId}
              proposalById={proposalById}
              questions={questionsByRequest[item.requestId] ?? []}
              onAnswerQuestion={onAnswerQuestion}
              testIdSuffix={suffix}
            />,
          );
          lastRenderedRole = "assistant";
        }
        index = nextIndex;
        continue;
      }

      nodes.push(renderAssistantBlock(item.id, item.value));
      index += 1;
    }
    return nodes;
  };

  return (
    <div className="space-y-4 pt-4" data-testid="course-authoring-assistant-messages">
      {sections.map((section, index) => (
        <section
          key={`${section.requestId}-${index}`}
          className="space-y-3"
          data-request-id={section.requestId}
        >
          {renderSection(section.items)}
        </section>
      ))}
      {activePendingQuestion && (
        <div data-image-gallery={activePendingQuestion.imageLookup ? "true" : undefined}>
          <ChatMessage
            messageMaxWidthClass={
              activePendingQuestion.imageLookup ? "flex-1 [&>div]:w-full" : undefined
            }
            id={`pending-question-${activePendingQuestion.taskId}-${activePendingQuestion.revision}`}
            role={"assistant" as const}
            aiName={aiName}
            contentNode={
              <AuthoringQuestionCard
                key={`${activePendingQuestion.taskId}-${activePendingQuestion.revision}`}
                question={activePendingQuestion}
                onAnswer={onAnswerQuestion}
                shortcuts
                header={
                  pendingQuestions.length > 1 && (
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-medium tabular-nums text-primary-800">
                        {t("courseAuthoring.conversation.questionProgress", {
                          current: activePendingIndex + 1,
                          total: pendingQuestions.length,
                        })}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 rounded-md text-primary-800 hover:bg-primary-100"
                        disabled={activePendingIndex === 0}
                        aria-label={t("courseAuthoring.conversation.questionPrevious")}
                        title={t("courseAuthoring.conversation.questionPrevious")}
                        onClick={() => setPendingQuestionIndex(activePendingIndex - 1)}
                      >
                        <ChevronLeft className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 rounded-md text-primary-800 hover:bg-primary-100"
                        disabled={activePendingIndex === pendingQuestions.length - 1}
                        aria-label={t("courseAuthoring.conversation.questionNext")}
                        title={t("courseAuthoring.conversation.questionNext")}
                        onClick={() => setPendingQuestionIndex(activePendingIndex + 1)}
                      >
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  )
                }
              />
            }
          />
        </div>
      )}
      {chatError && <ChatErrorNotice error={chatError} onRetry={onRetryChat} />}
    </div>
  );
};
