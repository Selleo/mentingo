import { useChat, type UIMessage } from "@ai-sdk/react";
import { Link } from "@remix-run/react";
import {
  AI_MENTOR_PRACTICE_STATUSES,
  DASHBOARD_WIDGET_SIZES,
  DASHBOARD_WIDGET_TYPES,
  createTextUiMessage,
  getUiMessageText,
  toUiMessageRole,
} from "@repo/shared";
import { AudioLines, Plus, SquareArrowRightEnter } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useCreateAiMentorPractice } from "~/api/mutations/useCreateAiMentorPractice";
import { useRetryAiMentorPractice } from "~/api/mutations/useRetryAiMentorPractice";
import { useAiMentorPracticeToday } from "~/api/queries/useAiMentorPracticeToday";
import {
  getCurrentThreadMessagesQueryKey,
  useCurrentThreadMessages,
} from "~/api/queries/useCurrentThreadMessages";
import { useLumaConfigured } from "~/api/queries/useLumaConfigured";
import { queryClient } from "~/api/queryClient";
import { AiChatGuidance } from "~/components/AiChatGuidance";
import { AiMentorReplayLoader } from "~/components/AiMentorReplayLoader";
import { Icon } from "~/components/Icon";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { PRACTICE_VOICE_ENTRY_STATE } from "~/modules/AiMentorPractice/aiMentorPractice.constants";
import { AiMentorPracticeMessages } from "~/modules/AiMentorPractice/components/AiMentorPracticeMessages";
import { createAiMentorChatTransport } from "~/modules/Courses/Lesson/AiMentorLesson/aiMentorChatTransport";
import { LessonComposerCenterContent } from "~/modules/Courses/Lesson/AiMentorLesson/components/LessonComposerCenterContent";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { VoiceTextComposer } from "~/modules/Voice/components/VoiceTextComposer";

import { AI_MENTOR_PRACTICE_HANDLES } from "../../../../../e2e/data/ai-mentor-practice/handles";
import { DashboardWidgetQueryState } from "../components/DashboardWidgetQueryState";
import { useScrollFade } from "../components/useScrollFade";
import {
  DashboardWidgetCard,
  DashboardWidgetContent,
  DashboardWidgetHeader,
} from "../components/WidgetCard";
import { dashboardSizeToSpan } from "../types";
import { DASHBOARD_WIDGET_REGISTRY } from "../widgetRegistry";

import type { GetThreadMessagesResponse } from "~/api/generated-api";
import type { DashboardWidgetSize } from "~/modules/Dashboard/Home/types";

const PRACTICE_SUGGESTIONS = [
  {
    labelKey: "aiMentorPractice.form.suggestions.delayedOrder.label",
    valueKey: "aiMentorPractice.form.suggestions.delayedOrder.value",
  },
  {
    labelKey: "aiMentorPractice.form.suggestions.orderMistake.label",
    valueKey: "aiMentorPractice.form.suggestions.orderMistake.value",
  },
  {
    labelKey: "aiMentorPractice.form.suggestions.sensitiveData.label",
    valueKey: "aiMentorPractice.form.suggestions.sensitiveData.value",
  },
] as const;

type ScenarioComposerProps = {
  compact: boolean;
  currentPlaceholder: string;
  inputTestId?: string;
  isPending: boolean;
  onFocusChange: (focused: boolean) => void;
  onScenarioChange: (value: string) => void;
  onSubmit: () => void;
  scenario: string;
  maxRows?: number;
};

function ScenarioComposer({
  compact,
  currentPlaceholder,
  inputTestId,
  isPending,
  onFocusChange,
  onScenarioChange,
  onSubmit,
  scenario,
  maxRows,
}: ScenarioComposerProps) {
  const { t } = useTranslation();

  return (
    <form
      className={cn(
        "min-h-0 min-w-0 rounded-mds-inner border border-mds-border bg-mds-bg-surface p-2 shadow-sm",
        compact && "rounded-lg",
      )}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="grid min-h-0 min-w-0 grid-cols-[2rem_minmax(0,1fr)_2rem_2rem] items-end gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-lg text-neutral-600 hover:bg-primary-50 hover:text-primary-700"
              data-testid={AI_MENTOR_PRACTICE_HANDLES.SUGGESTIONS_TRIGGER}
              aria-label={t("aiMentorPractice.form.suggestions.title")}
            >
              <Plus className="size-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            side="top"
            className="w-[min(22rem,calc(100vw-3rem))] rounded-xl border-neutral-200 p-1.5 shadow-lg"
          >
            <DropdownMenuLabel className="px-2.5 py-2 text-xs font-semibold text-neutral-800">
              {t("aiMentorPractice.form.suggestions.title")}
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-neutral-100" />
            {PRACTICE_SUGGESTIONS.map(({ labelKey, valueKey }) => (
              <DropdownMenuItem
                key={valueKey}
                data-testid={AI_MENTOR_PRACTICE_HANDLES.SUGGESTION}
                className="cursor-pointer rounded-lg px-2.5 py-2.5 outline-none transition-colors focus:bg-primary-50"
                onSelect={() => onScenarioChange(t(valueKey))}
              >
                <span className="min-w-0">
                  <span className="body-sm-md block text-neutral-900">{t(labelKey)}</span>
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <VoiceTextComposer
          isVoiceMode={false}
          input={scenario}
          currentPlaceholder={currentPlaceholder}
          voiceLevel={0}
          onInputChange={onScenarioChange}
          onSubmit={onSubmit}
          onFocusChange={onFocusChange}
          inputTestId={inputTestId}
          ariaLabel={t("aiMentorPractice.form.scenario")}
          maxRows={maxRows}
        />

        <AiChatGuidance />
        <Button
          type="submit"
          size="icon"
          className="size-8 rounded-lg"
          disabled={!scenario.trim() || isPending}
          data-testid={AI_MENTOR_PRACTICE_HANDLES.SUBMIT_BUTTON}
          aria-label={t("aiMentorPractice.form.submit")}
        >
          <Icon name="Send" className="size-4" />
        </Button>
      </div>
    </form>
  );
}

type ConversationComposerProps = {
  disabled: boolean;
  message: string;
  onMessageChange: (value: string) => void;
  onSubmit: () => void;
};

function ConversationComposer({
  disabled,
  message,
  onMessageChange,
  onSubmit,
}: ConversationComposerProps) {
  const { t } = useTranslation();

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <LessonComposerCenterContent
        isVoiceMode={false}
        compact
        input={message}
        placeholder={t("studentCourseView.lesson.aiMentorLesson.sendMessage")}
        voiceLevel={0}
        onInputChange={(event) => onMessageChange(event.target.value)}
        onSubmit={onSubmit}
        ariaLabel={t("aiMentorPractice.message")}
        textInputTestId={AI_MENTOR_PRACTICE_HANDLES.WIDGET_MESSAGE_INPUT}
      />
      <AiChatGuidance />
      <Button
        type="submit"
        size="icon"
        className="size-8 shrink-0 rounded-lg"
        disabled={disabled || !message.trim()}
        aria-label={t("aiMentorPractice.send")}
      >
        <Icon name="Send" className="size-4" />
      </Button>
    </form>
  );
}

export function WidgetStudentAiMentorPractice({
  widgetSize = DASHBOARD_WIDGET_SIZES.TWO_BY_TWO,
}: {
  widgetSize?: DashboardWidgetSize;
}) {
  const { t } = useTranslation();
  const shouldReduceMotion = useReducedMotion();
  const introScrollFade = useScrollFade();
  const language = useLanguageStore((state) => state.language);
  const { data, isLoading, isError, refetch } = useAiMentorPracticeToday();
  const { data: lumaConfigured } = useLumaConfigured();
  const { mutateAsync: createPractice, isPending: isCreating } = useCreateAiMentorPractice();
  const { mutateAsync: retryPractice, isPending: isRetrying } = useRetryAiMentorPractice();
  const [scenario, setScenario] = useState("");
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [isScenarioFocused, setIsScenarioFocused] = useState(false);
  const [message, setMessage] = useState("");
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const placeholders = useMemo(() => PRACTICE_SUGGESTIONS.map(({ valueKey }) => t(valueKey)), [t]);
  const metadata = DASHBOARD_WIDGET_REGISTRY[DASHBOARD_WIDGET_TYPES.AI_MENTOR_PRACTICE];
  const threadId = data?.threadId ?? "";
  const { data: persistedMessages, isLoading: isMessagesLoading } = useCurrentThreadMessages({
    isThreadLoading: !threadId,
    threadId,
  });
  const transport = useMemo(() => createAiMentorChatTransport(threadId), [threadId]);
  const { messages, setMessages, sendMessage, status } = useChat({
    transport,
    onFinish: async () => {
      if (!threadId) return;

      await queryClient.invalidateQueries({
        queryKey: getCurrentThreadMessagesQueryKey(threadId),
      });
    },
  });

  useEffect(() => {
    if (
      scenario.trim().length > 0 ||
      isScenarioFocused ||
      shouldReduceMotion ||
      placeholders.length < 2
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      setPlaceholderIndex((current) => (current + 1) % placeholders.length);
    }, 3200);

    return () => window.clearInterval(interval);
  }, [isScenarioFocused, placeholders.length, scenario, shouldReduceMotion]);

  useEffect(() => {
    if (!persistedMessages?.data || messages.length > 0) return;

    setMessages(
      persistedMessages.data.map((item) =>
        createTextUiMessage<UIMessage>({
          id: item.id,
          role: toUiMessageRole<UIMessage["role"]>(item.role),
          content: item.content,
        }),
      ),
    );
  }, [messages.length, persistedMessages, setMessages]);

  useEffect(() => {
    if (!threadId || messages.length === 0) return;

    queryClient.setQueryData<GetThreadMessagesResponse>(
      getCurrentThreadMessagesQueryKey(threadId),
      {
        data: messages
          .map((item) => ({
            id: item.id,
            role: item.role,
            content: getUiMessageText(item),
          }))
          .filter((item) => item.content.trim().length > 0),
      },
    );
  }, [messages, threadId]);

  useEffect(() => {
    messagesContainerRef.current?.scrollTo({
      top: messagesContainerRef.current.scrollHeight,
      behavior: shouldReduceMotion ? "auto" : "smooth",
    });
  }, [messages, shouldReduceMotion]);

  const handleCreate = async () => {
    const value = scenario.trim();

    if (!value || isCreating) return;
    await createPractice({ scenario: value, language });
    setScenario("");
  };

  const isSending = status === "submitted" || status === "streaming";
  const handleSend = () => {
    const value = message.trim();

    if (!value || !threadId || isSending) return;
    setMessage("");
    void sendMessage({ text: value });
  };

  const isActive = data?.threadStatus === "active";
  const canOpenVoice = isActive && Boolean(threadId && lumaConfigured?.voiceMentorEnabled);
  const startVoiceLabel = t("studentCourseView.lesson.aiMentorLesson.startVoiceMentor");
  const scenarioMaxRows = Math.min(2, Math.max(1, dashboardSizeToSpan(widgetSize).rows));
  const lastMessage = messages[messages.length - 1];
  const showChatLoader =
    isSending &&
    !(lastMessage?.role === "assistant" && getUiMessageText(lastMessage).trim().length > 0);

  const renderWidgetContent = () => {
    if (isLoading || isError) {
      return (
        <DashboardWidgetQueryState
          isLoading={isLoading}
          isError={isError}
          onRetry={() => void refetch()}
        />
      );
    }

    if (!data) {
      return (
        <div
          ref={introScrollFade.ref}
          className={cn(
            "flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-3 sm:gap-4 sm:px-4 sm:pb-4",
            introScrollFade.className,
          )}
        >
          <div className="max-w-2xl shrink-0">
            <p className="body-base-md text-neutral-950">
              {t("dashboardHome.widgets.studentTiles.aiMentorPractice.emptyPrompt")}
            </p>
            <p className="body-sm mt-1 text-neutral-800">
              {t("aiMentorPractice.form.scenarioHint")}
            </p>
          </div>
          <div className="mt-auto w-full shrink-0">
            <ScenarioComposer
              compact={scenarioMaxRows === 1}
              currentPlaceholder={
                placeholders[placeholderIndex] ?? t("aiMentorPractice.form.scenarioPlaceholder")
              }
              inputTestId={AI_MENTOR_PRACTICE_HANDLES.SCENARIO_INPUT}
              isPending={isCreating}
              scenario={scenario}
              onScenarioChange={setScenario}
              onFocusChange={setIsScenarioFocused}
              onSubmit={() => void handleCreate()}
              maxRows={scenarioMaxRows}
            />
          </div>
        </div>
      );
    }

    if (
      data.status === AI_MENTOR_PRACTICE_STATUSES.QUEUED ||
      data.status === AI_MENTOR_PRACTICE_STATUSES.PROCESSING
    ) {
      return (
        <AiMentorReplayLoader
          testId={AI_MENTOR_PRACTICE_HANDLES.WIDGET_GENERATING}
          text={t(`dashboardHome.widgets.studentTiles.aiMentorPractice.status.${data.status}`)}
          className="py-5"
        />
      );
    }

    if (data.status === AI_MENTOR_PRACTICE_STATUSES.FAILED) {
      return (
        <div
          data-testid={AI_MENTOR_PRACTICE_HANDLES.WIDGET_FAILED}
          className="flex flex-1 flex-col items-center justify-center gap-3 px-5 text-center"
        >
          <p className="body-sm text-neutral-800">
            {t("dashboardHome.widgets.studentTiles.aiMentorPractice.status.failed")}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRetrying}
            data-testid={AI_MENTOR_PRACTICE_HANDLES.WIDGET_RETRY}
            onClick={() => void retryPractice(data.id)}
          >
            {isRetrying ? t("common.button.loading") : t("aiMentorPractice.retry")}
          </Button>
        </div>
      );
    }

    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0 border-b border-neutral-100 px-4 py-2.5">
          <p className="body-sm-md truncate text-neutral-900">
            {data.title ?? t("dashboardHome.widgets.studentTiles.aiMentorPractice.emptyPrompt")}
          </p>
        </div>

        <AiMentorPracticeMessages
          messages={messages}
          isMessagesLoading={isMessagesLoading}
          showChatLoader={showChatLoader}
          aiMentorName={data.aiMentorName ?? t("aiMentorPractice.mentorName")}
          messagesContainerRef={messagesContainerRef}
        />

        {isActive && (
          <div className="shrink-0 border-t border-neutral-100 bg-neutral-50/70 px-3 py-2.5">
            <ConversationComposer
              disabled={isSending}
              message={message}
              onMessageChange={setMessage}
              onSubmit={handleSend}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <DashboardWidgetCard
      testId={AI_MENTOR_PRACTICE_HANDLES.WIDGET}
      // The chat is drawn for a light surface, so only the opening prompt is dark.
      className={cn({ "mds-surface-inverse": !data })}
    >
      <DashboardWidgetHeader
        title={t(metadata.titleKey)}
        info={t("dashboardHome.widgets.studentTiles.aiMentorPractice.dailyRefreshInfo")}
        titleBadge={
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge
                  variant="secondary"
                  className="uppercase"
                  data-testid={AI_MENTOR_PRACTICE_HANDLES.WIDGET_BETA_BADGE}
                >
                  Beta
                </Badge>
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("studentLessonView.tooltip.beta")}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        }
        icon={metadata.icon}
        dataScope={metadata.dataScope}
        iconClassName={metadata.iconClassName}
        iconContainerClassName={metadata.iconContainerClassName}
        headerAction={
          data ? (
            <div className="flex items-center gap-1">
              {canOpenVoice && (
                <Link
                  to={`/ai-mentor/practice/${data.id}`}
                  state={PRACTICE_VOICE_ENTRY_STATE}
                  data-testid={AI_MENTOR_PRACTICE_HANDLES.WIDGET_VOICE_LINK}
                  className="inline-flex size-8 items-center justify-center rounded-md text-neutral-500 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-1"
                  aria-label={startVoiceLabel}
                  title={startVoiceLabel}
                >
                  <AudioLines className="size-4" aria-hidden="true" />
                </Link>
              )}
              <Link
                to={`/ai-mentor/practice/${data.id}`}
                data-testid={AI_MENTOR_PRACTICE_HANDLES.CONTINUE_LINK}
                className="inline-flex size-8 items-center justify-center rounded-md text-neutral-500 transition-[color,transform] duration-75 hover:text-neutral-700 active:scale-95 active:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-700 focus-visible:ring-offset-1 motion-reduce:transition-none"
                aria-label={t("dashboardHome.widgets.studentTiles.aiMentorPractice.continueCta")}
                title={t("dashboardHome.widgets.studentTiles.aiMentorPractice.continueCta")}
              >
                <SquareArrowRightEnter className="size-4" aria-hidden="true" />
              </Link>
            </div>
          ) : undefined
        }
      />
      <DashboardWidgetContent className="relative flex min-h-0 flex-col !overflow-hidden">
        {renderWidgetContent()}
      </DashboardWidgetContent>
    </DashboardWidgetCard>
  );
}
