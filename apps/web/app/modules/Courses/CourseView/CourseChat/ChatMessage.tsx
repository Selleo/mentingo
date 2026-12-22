import { format, formatDistanceToNow } from "date-fns";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  useDeleteCourseChatMessage,
  useToggleCourseChatMessageReaction,
} from "~/api/queries/course-chat/useCourseChat";
import { UserAvatar } from "~/components/UserProfile/UserAvatar";
import { cn } from "~/lib/utils";
import { getDateLocale } from "~/utils/getDateLocale";

import { COURSE_DISCUSSION_HANDLES } from "../../../../../e2e/data/courses/handles";

import { ChatMessageActions } from "./ChatMessageActions";
import { renderMessageContent } from "./courseChatUtils";
import { DeleteCourseChatMessageDialog } from "./DeleteCourseChatMessageDialog";
import { ReactionButton } from "./ReactionButton";

import type { CourseChatMessage, CourseChatUser } from "~/api/queries/course-chat/courseChatTypes";

type ChatMessageProps = {
  message: CourseChatMessage;
  users: CourseChatUser[];
  usersById: Map<string, CourseChatUser>;
  currentUserId: string;
  canDeleteAnyMessage: boolean;
  showAvatar?: boolean;
  showMeta?: boolean;
  onReply?: () => void;
};

export function ChatMessage({
  message,
  users,
  usersById,
  currentUserId,
  canDeleteAnyMessage,
  showAvatar = true,
  showMeta = true,
  onReply,
}: ChatMessageProps) {
  const { t, i18n } = useTranslation();
  const authorPresence = usersById.get(message.userId);
  const authorName = authorPresence
    ? `${authorPresence.firstName} ${authorPresence.lastName}`
    : `${message.user.firstName} ${message.user.lastName}`;
  const avatarReference = authorPresence?.avatarReference || message.user.avatarReference;
  const isOwnMessage = message.userId === currentUserId;
  const isDeleted = Boolean(message.deletedAt);
  const canDeleteMessage = !isDeleted && (canDeleteAnyMessage || isOwnMessage);
  const toggleReaction = useToggleCourseChatMessageReaction();
  const deleteMessage = useDeleteCourseChatMessage();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const reactions = message.reactions ?? [];
  const confirmDelete = () => {
    deleteMessage.mutate(message.id, {
      onSuccess: () => setDeleteDialogOpen(false),
    });
  };

  const relativeCreatedAt = formatDistanceToNow(new Date(message.createdAt), {
    addSuffix: true,
    locale: getDateLocale(i18n.language),
  });
  const showsMeta = showMeta && !isDeleted;

  return (
    <div
      className="group flex w-full min-w-0 gap-x-mds-12"
      data-testid={COURSE_DISCUSSION_HANDLES.message(message.id)}
    >
      {showAvatar && !isDeleted ? (
        <MessageAvatar
          messageId={message.id}
          userName={authorName}
          avatarReference={avatarReference}
          isOnline={Boolean(authorPresence?.isOnline)}
        />
      ) : (
        <div className="size-8 shrink-0" />
      )}
      <div className="relative w-full min-w-0">
        {showsMeta && (
          <div className="mb-mds-4 flex flex-wrap items-baseline gap-x-mds-8 gap-y-0.5">
            <span className="text-sm font-bold text-mds-text">{authorName}</span>
            <span
              className="text-xs text-mds-text-muted"
              title={format(new Date(message.createdAt), "dd.MM.yyyy HH:mm")}
            >
              {relativeCreatedAt}
            </span>
          </div>
        )}
        <div className="relative w-full">
          {!isDeleted && (onReply || canDeleteMessage) && (
            <ChatMessageActions
              messageId={message.id}
              reactions={reactions}
              canReply={Boolean(onReply)}
              canDelete={canDeleteMessage}
              isDeleting={deleteMessage.isPending}
              onReply={onReply}
              onDelete={() => setDeleteDialogOpen(true)}
            />
          )}
          <div
            className={cn("max-w-full text-sm text-mds-text", {
              "italic text-mds-text-muted": isDeleted,
            })}
            data-testid={COURSE_DISCUSSION_HANDLES.messageContent(message.id)}
            data-deleted={isDeleted}
          >
            <p className="whitespace-pre-wrap break-words">
              {isDeleted
                ? t("studentCourseView.courseChat.deletedMessage")
                : renderMessageContent(message.content, users)}
            </p>
          </div>
        </div>
        {!isDeleted && reactions.length > 0 && (
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {reactions.map((reactionSummary) => (
              <ReactionButton
                key={reactionSummary.reaction}
                reaction={reactionSummary.reaction}
                count={reactionSummary.count}
                reactedByCurrentUser={reactionSummary.reactedByCurrentUser}
                disabled={toggleReaction.isPending}
                tooltip={t("studentCourseView.courseChat.reactWith", {
                  reaction: reactionSummary.reaction,
                })}
                testId={COURSE_DISCUSSION_HANDLES.messageReactionSummary(
                  message.id,
                  reactionSummary.reaction,
                )}
                onClick={() =>
                  toggleReaction.mutate({
                    messageId: message.id,
                    reaction: reactionSummary.reaction,
                  })
                }
              />
            ))}
          </div>
        )}
      </div>
      <DeleteCourseChatMessageDialog
        open={deleteDialogOpen}
        isDeleting={deleteMessage.isPending}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={confirmDelete}
        title={t("studentCourseView.courseChat.deleteMessageConfirmationTitle")}
        description={t("studentCourseView.courseChat.deleteMessageConfirmationDescription")}
        cancelLabel={t("common.button.cancel")}
        deleteLabel={t("common.button.delete")}
      />
    </div>
  );
}

function MessageAvatar({
  avatarReference,
  isOnline,
  messageId,
  userName,
}: {
  avatarReference: string | null;
  isOnline: boolean;
  messageId: string;
  userName: string;
}) {
  return (
    <div className="relative size-8 shrink-0 overflow-visible">
      <UserAvatar
        className="size-8 bg-neutral-100 ring-1 ring-neutral-200"
        userName={userName}
        profilePictureUrl={avatarReference}
      />
      <span
        data-testid={COURSE_DISCUSSION_HANDLES.messageAuthorPresence(messageId)}
        data-online={isOnline}
        className={cn(
          "absolute bottom-0 right-0 z-10 size-2.5 rounded-full border-[1.5px] border-background",
          {
            "bg-emerald-500": isOnline,
            "bg-neutral-300": !isOnline,
          },
        )}
      />
    </div>
  );
}
