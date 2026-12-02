import {
  ASSISTANT_MESSAGE_ROLES,
  ASSISTANT_MESSAGE_STATUSES,
  ASSISTANT_RUN_ACTIVITIES,
} from "@repo/shared";
import { Copy, Check, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { usePersonDisplay } from "~/modules/AiPeople/personContext";
import { PersonMessageText } from "~/modules/AiPeople/PersonMessageText";
import ChatLoader from "~/modules/Courses/Lesson/AiMentorLesson/components/ChatLoader";
import ChatMessage from "~/modules/Courses/Lesson/AiMentorLesson/components/ChatMessage";
import { LiveCreatorEntry } from "~/modules/LiveCreators/LiveCreatorEntry";

import { ASSISTANT_HANDLES } from "../../../../e2e/data/assistant/handles";

import { AssistantMarkdown } from "./AssistantMarkdown";

import type { AssistantMessage, AssistantRun } from "../assistant.types";

export function AssistantMessageView({
  message,
  activity,
}: {
  message: AssistantMessage;
  activity?: AssistantRun["activity"];
}) {
  const { t } = useTranslation();
  const display = usePersonDisplay(message.mentions);
  const readableText = display(message.text);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const isUser = message.role === ASSISTANT_MESSAGE_ROLES.USER;
  const running =
    message.status === ASSISTANT_MESSAGE_STATUSES.PENDING ||
    message.status === ASSISTANT_MESSAGE_STATUSES.RUNNING;
  const phase =
    activity ??
    (message.status === ASSISTANT_MESSAGE_STATUSES.PENDING
      ? ASSISTANT_RUN_ACTIVITIES.STARTING
      : ASSISTANT_RUN_ACTIVITIES.THINKING);
  const progressLabel = t(`assistant.activity.${phase}`);

  if (!isUser && running && !message.text) {
    return (
      <div data-testid={ASSISTANT_HANDLES.MESSAGE}>
        <ChatLoader aiName={t("navigationSideBar.aiAssistant")} status={progressLabel} />
      </div>
    );
  }

  return (
    <ChatMessage
      id={message.id}
      role={message.role}
      aiName={t("navigationSideBar.aiAssistant")}
      testId={ASSISTANT_HANDLES.MESSAGE}
      messageMaxWidthClass="max-w-[calc(100%-3.25rem)] sm:max-w-[82%]"
      contentNode={
        isUser ? (
          <PersonMessageText text={message.text} mentions={message.mentions} />
        ) : (
          <div className="min-w-0">
            {message.text && (
              <AssistantMarkdown
                mentions={message.mentions}
                text={message.text}
                sources={message.sources}
              />
            )}
            {!running && message.creatorAction && (
              <LiveCreatorEntry
                {...message.creatorAction}
                threadId={message.threadId}
                messageId={message.id}
              />
            )}
            {running && (
              <p
                role="status"
                className="mt-3 flex items-center gap-2 text-sm leading-6 text-neutral-800 dark:text-neutral-300"
              >
                <LoaderCircle className="size-3.5 animate-spin motion-reduce:animate-none" />
                {progressLabel}
              </p>
            )}
            {(message.status === ASSISTANT_MESSAGE_STATUSES.FAILED ||
              message.status === ASSISTANT_MESSAGE_STATUSES.CANCELLED) && (
              <p
                role="status"
                className="mt-3 rounded-lg bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-xs text-neutral-600 dark:text-neutral-400"
              >
                {t(`assistant.${message.status}`)}
              </p>
            )}
            {message.text && !running && (
              <Button
                variant="ghost"
                size="xs"
                className="mt-3 gap-1.5 text-neutral-500 dark:text-neutral-400"
                aria-label={t("assistant.copy")}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(readableText);
                    setCopied(true);
                    timer.current = setTimeout(() => setCopied(false), 2000);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                <span className="text-xs">{t(copied ? "assistant.copied" : "assistant.copy")}</span>
              </Button>
            )}
          </div>
        )
      }
    />
  );
}
