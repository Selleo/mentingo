import { formatDistanceToNow, isSameMinute } from "date-fns";
import { MessagesSquare } from "lucide-react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useSetCourseChatThreadFollowing } from "~/api/queries/course-chat/useCourseChat";
import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { FollowDiscussionButton } from "~/components/FollowDiscussionButton/FollowDiscussionButton";
import { Button } from "~/components/ui/button";
import { UserAvatar } from "~/components/UserProfile/UserAvatar";
import { cn } from "~/lib/utils";
import { getDateLocale } from "~/utils/getDateLocale";

import { COURSE_DISCUSSION_HANDLES } from "../../../../../e2e/data/courses/handles";

import { ChatMessage } from "./ChatMessage";
import { CourseChatMessageForm, courseChatFieldClassName } from "./CourseChatMessageForm";
import { MessagesSkeleton } from "./CourseChatStates";

import type {
  CourseChatMessage,
  CourseChatMessagePreview,
  CourseChatUser,
  CourseChatUserProfile,
} from "~/api/queries/course-chat/courseChatTypes";

type MainThreadMessageProps = {
  message: CourseChatMessage;
  isOpen: boolean;
  isRequested: boolean;
  isLoadingReplies: boolean;
  replies: CourseChatMessage[];
  users: CourseChatUser[];
  usersById: Map<string, CourseChatUser>;
  mentionableUsers: CourseChatUser[];
  currentUserId: string;
  canDeleteAnyMessage: boolean;
  isSendingReply: boolean;
  hasMoreReplies: boolean;
  isFetchingMoreReplies: boolean;
  onToggle: () => void;
  onReplySubmit: (content: string, options: { onSuccess: () => void }) => void;
  onLoadMoreReplies: () => void;
};

export function MainThreadMessage({
  message,
  isOpen,
  isRequested,
  isLoadingReplies,
  replies,
  users,
  usersById,
  mentionableUsers,
  currentUserId,
  canDeleteAnyMessage,
  isSendingReply,
  hasMoreReplies,
  isFetchingMoreReplies,
  onToggle,
  onReplySubmit,
  onLoadMoreReplies,
}: MainThreadMessageProps) {
  const { t, i18n } = useTranslation();
  const { data: currentUser } = useCurrentUser();
  const currentUserName = [currentUser?.firstName, currentUser?.lastName].filter(Boolean).join(" ");
  const { mutate: setFollowing, isPending: isChangingFollowing } = useSetCourseChatThreadFollowing(
    message.courseId,
  );
  const replyCount = message.replyCount;
  const displayedReplyCountText = replyCount
    ? t("studentCourseView.courseChat.repliesCount", {
        count: Math.min(replyCount, 99),
        countLabel: getCappedReplyCountLabel(replyCount),
      })
    : null;
  const latestReplyDistance = message.latestReply
    ? formatDistanceToNow(new Date(message.latestReply.createdAt), {
        addSuffix: true,
        locale: getDateLocale(i18n.language),
      })
    : null;
  const repliesContent = match({ isLoadingReplies, hasReplies: replies.length > 0 })
    .with({ isLoadingReplies: true }, () => <MessagesSkeleton />)
    .with({ hasReplies: true }, () =>
      replies.map((message, index) => {
        const previousMessage = replies[index - 1];
        const isChained =
          previousMessage?.userId === message.userId &&
          isSameMinute(new Date(previousMessage.createdAt), new Date(message.createdAt));

        return (
          <ChatMessage
            key={message.id}
            message={message}
            users={users}
            usersById={usersById}
            currentUserId={currentUserId}
            canDeleteAnyMessage={canDeleteAnyMessage}
            showAvatar={!isChained}
            showMeta={!isChained}
          />
        );
      }),
    )
    .otherwise(() => null);

  return (
    <article
      ref={isRequested ? scrollIntoView : undefined}
      className="rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-16 md:p-mds-24"
      data-testid={COURSE_DISCUSSION_HANDLES.thread(message.id)}
    >
      <ChatMessage
        message={message}
        users={users}
        usersById={usersById}
        currentUserId={currentUserId}
        canDeleteAnyMessage={canDeleteAnyMessage}
        onReply={message.deletedAt ? undefined : onToggle}
      />

      <div className="mt-mds-8 flex flex-wrap items-center gap-2 pl-11">
        {message.latestReply && (
          <LatestReplyAvatars
            replies={replies.length ? replies : message.replyParticipants}
            usersById={usersById}
          />
        )}
        <button
          type="button"
          className="inline-flex items-center gap-x-mds-4 rounded-mds-field px-mds-4 text-sm font-semibold text-mds-text-muted transition-colors duration-mds-control hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
          data-testid={COURSE_DISCUSSION_HANDLES.repliesToggle(message.id)}
          onClick={onToggle}
        >
          <MessagesSquare aria-hidden className="size-4" />
          {replyCount ? displayedReplyCountText : t("studentCourseView.courseChat.reply")}
        </button>
        {!message.deletedAt && (
          <FollowDiscussionButton
            compact
            className="h-auto px-mds-4 font-sans text-sm normal-case tracking-normal"
            isFollowing={message.isFollowing}
            isPending={isChangingFollowing}
            testId={COURSE_DISCUSSION_HANDLES.threadFollowButton(message.id)}
            onToggle={() =>
              setFollowing({ messageId: message.id, isFollowing: !message.isFollowing })
            }
          />
        )}
        {latestReplyDistance && (
          <span className="text-sm text-mds-text-muted">{latestReplyDistance}</span>
        )}
      </div>

      {isOpen && (
        <div
          className="mt-mds-12 pl-11"
          data-testid={COURSE_DISCUSSION_HANDLES.replies(message.id)}
        >
          <div className="flex flex-col gap-y-mds-16">
            {repliesContent}

            {hasMoreReplies && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 self-start px-2 text-xs text-neutral-800"
                disabled={isFetchingMoreReplies}
                data-testid={COURSE_DISCUSSION_HANDLES.LOAD_MORE_REPLIES_BUTTON}
                onClick={onLoadMoreReplies}
              >
                {t("studentCourseView.courseChat.loadMoreReplies")}
              </Button>
            )}

            {!message.deletedAt && (
              <CourseChatMessageForm
                users={mentionableUsers}
                placeholder={t("studentCourseView.courseChat.replyPlaceholder")}
                isSubmitting={isSendingReply}
                onSubmit={onReplySubmit}
                formClassName="flex gap-x-mds-12"
                wrapperClassName="flex min-w-0 flex-1 flex-col gap-y-mds-8"
                leading={
                  <UserAvatar
                    className="size-8 shrink-0 bg-neutral-100 ring-1 ring-neutral-200"
                    userName={currentUserName}
                    profilePictureUrl={currentUser?.profilePictureUrl}
                  />
                }
                textareaClassName={cn(courseChatFieldClassName, "min-h-20")}
                testIds={{
                  form: COURSE_DISCUSSION_HANDLES.replyForm(message.id),
                  input: COURSE_DISCUSSION_HANDLES.replyInput(message.id),
                  sendButton: COURSE_DISCUSSION_HANDLES.replySendButton(message.id),
                }}
              />
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function scrollIntoView(element: HTMLElement | null) {
  element?.scrollIntoView({ block: "center" });
}

function LatestReplyAvatars({
  replies,
  usersById,
}: {
  replies: CourseChatMessagePreview[] | CourseChatUserProfile[];
  usersById: Map<string, CourseChatUser>;
}) {
  const orderedReplies = areMessagePreviews(replies)
    ? [...replies].sort(
        (firstReply, secondReply) =>
          new Date(secondReply.createdAt).getTime() - new Date(firstReply.createdAt).getTime(),
      )
    : replies;

  const participants = orderedReplies.reduce<CourseChatUserProfile[]>((acc, reply) => {
    const replyUser = "user" in reply ? reply.user : reply;

    if (acc.some((user) => user.id === replyUser.id)) return acc;

    const user = usersById.get(replyUser.id) ?? replyUser;
    acc.push(user);

    return acc;
  }, []);

  if (!participants.length) return null;

  return (
    <div className="flex -space-x-1">
      {participants.slice(0, 3).map((user) => {
        const userName = `${user.firstName} ${user.lastName}`;

        return (
          <UserAvatar
            key={user.id}
            className="size-4 bg-neutral-100 ring-1 ring-background"
            userName={userName}
            profilePictureUrl={user.avatarReference}
          />
        );
      })}
    </div>
  );
}

function getCappedReplyCountLabel(replyCount: number) {
  return replyCount > 99 ? "99+" : String(replyCount);
}

function areMessagePreviews(
  replies: CourseChatMessagePreview[] | CourseChatUserProfile[],
): replies is CourseChatMessagePreview[] {
  return replies.some((reply) => "user" in reply);
}
