import { getUiMessageText } from "@repo/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import Markdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

import { useCurrentUserSuspense } from "~/api/queries";
import { Icon } from "~/components/Icon";
import { Avatar, AvatarFallback, AvatarImage } from "~/components/ui/avatar";
import { UserAvatar } from "~/components/UserProfile/UserAvatar";
import { cn } from "~/lib/utils";
import { useMentionMarkdown } from "~/modules/AiPeople/useMentionMarkdown";
import { variants } from "~/modules/Courses/Lesson/AiMentorLesson/components/variants";

import type { UIMessage } from "@ai-sdk/react";
import type { ReactNode } from "react";
import type { LessonPreviewUser } from "~/modules/Courses/Lesson/types";
import "katex/dist/katex.min.css";

interface ChatMessageProps {
  id: string;
  role: "assistant" | "user" | "data" | "system";
  content?: string;
  mentions?: { ref: string; displayName: string }[];
  contentNode?: ReactNode;
  parts?: UIMessage["parts"];
  user?: { name?: string; email?: string };
  name?: string;
  email?: string;
  userName?: string;
  aiName?: string | null;
  avatarUrl?: string;
  previewUser?: LessonPreviewUser;
  messageMaxWidthClass?: string;
  testId?: string;
  contentTestId?: string;
  contentNodeOwnsSurface?: boolean;
  /** Puts replies in a bubble too and keeps sender names for screen readers only. */
  isBubbleChat?: boolean;
  /** For narrow panels: no avatars, sender names for screen readers only, a light user bubble. */
  isCompact?: boolean;
  /** Actions shown under the message, outside its bubble. */
  footer?: ReactNode;
}

const ChatMessage = ({
  id,
  role,
  content,
  contentNode,
  mentions,
  parts,
  user,
  name,
  userName,
  aiName,
  avatarUrl,
  previewUser,
  messageMaxWidthClass = "max-w-[90%]",
  testId,
  contentTestId,
  contentNodeOwnsSurface = false,
  isBubbleChat = false,
  isCompact = false,
  footer,
}: ChatMessageProps) => {
  const { t } = useTranslation();
  const mentionMarkdown = useMentionMarkdown(mentions);
  const { data: currentUser } = useCurrentUserSuspense();

  const isAssistant = role === "assistant";
  const textContent = content ?? getUiMessageText({ parts });

  const currentUserDisplayName =
    `${currentUser?.firstName ?? ""} ${currentUser?.lastName ?? ""}`.trim();

  const profilePictureUrl = useMemo(() => {
    return previewUser ? previewUser.profilePictureUrl : currentUser?.profilePictureUrl;
  }, [previewUser, currentUser?.profilePictureUrl]);

  const displayName = useMemo(() => {
    if (isAssistant) {
      return aiName ?? t("studentCourseView.lesson.aiMentorLesson.aiMentorName");
    }

    const fallbackName = previewUser?.displayName ?? currentUserDisplayName;

    return (
      userName ||
      user?.name ||
      name ||
      fallbackName ||
      t("studentCourseView.lesson.aiMentorLesson.userName")
    );
  }, [aiName, currentUserDisplayName, isAssistant, name, previewUser, t, user?.name, userName]);

  // The stream can create an assistant message before its first text delta.
  // ChatLoader owns the avatar/name until there is an actual reply to display.
  if (isAssistant && contentNode == null && !textContent.trim()) return null;

  return (
    <div
      key={id}
      data-testid={testId}
      className={cn(
        "flex max-w-full gap-3",
        isAssistant ? "flex-row items-start" : "flex-row-reverse items-end",
      )}
    >
      <div
        className={cn("flex size-10 flex-shrink-0 items-center justify-center rounded-full", {
          hidden: isCompact || (isBubbleChat && !isAssistant),
        })}
      >
        {isAssistant ? (
          <Avatar className="size-full flex items-center justify-center bg-primary-100">
            <AvatarImage src={avatarUrl} />
            <AvatarFallback>
              <Icon name="AiMentor" className="p-1 text-primary-600" />
            </AvatarFallback>
          </Avatar>
        ) : (
          <div className="flex size-full items-center justify-center rounded-full bg-gray-200">
            <UserAvatar userName={displayName} profilePictureUrl={profilePictureUrl} />
          </div>
        )}
      </div>

      <div
        className={cn(
          "min-w-0 flex flex-col gap-1",
          messageMaxWidthClass,
          isAssistant ? "items-start" : "items-end",
        )}
      >
        <span
          className={cn("text-sm font-semibold text-primary-900 dark:text-primary-100", {
            "sr-only": isBubbleChat || isCompact,
          })}
        >
          {displayName}
        </span>

        <div
          data-testid={contentTestId}
          className={cn(
            "w-fit max-w-full rounded-xl text-sm leading-relaxed break-words text-foreground",
            {
              "bg-brand px-4 py-2 text-contrast [&_[data-person-mention]]:text-inherit [&_[data-person-mention]]:underline":
                !isAssistant && !contentNodeOwnsSurface && !isCompact,
              "bg-primary-100 px-3 py-2": !isAssistant && !contentNodeOwnsSurface && isCompact,
              "bg-mds-bg-page px-4 py-3": isAssistant && isBubbleChat,
            },
          )}
        >
          {contentNode ??
            (isAssistant ? (
              <Markdown
                components={variants}
                remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: false }]]}
                rehypePlugins={[mentionMarkdown, rehypeKatex]}
              >
                {textContent}
              </Markdown>
            ) : (
              textContent
            ))}
        </div>
        {footer}
      </div>
    </div>
  );
};

export default ChatMessage;
