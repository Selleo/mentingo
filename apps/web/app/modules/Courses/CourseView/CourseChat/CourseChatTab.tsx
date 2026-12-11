import { useCallback, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import {
  COURSE_CHAT_MESSAGES_PER_PAGE,
  cacheCourseChatMessagesPage,
  useInfiniteCourseChatReplies,
  useCourseChatMessages,
  useCourseChatUsers,
  useCreateCourseChatMessage,
} from "~/api/queries/course-chat/useCourseChat";
import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { Pagination } from "~/components/Pagination/Pagination";
import { useToast } from "~/components/ui/use-toast";
import { UserAvatar } from "~/components/UserProfile/UserAvatar";
import { cn } from "~/lib/utils";

import { COURSE_DISCUSSION_HANDLES } from "../../../../../e2e/data/courses/handles";

import { CourseChatMessageForm, courseChatFieldClassName } from "./CourseChatMessageForm";
import { EmptyState, MainFeedSkeleton } from "./CourseChatStates";
import { getMentionedUserIds } from "./courseChatUtils";
import { MainThreadMessage } from "./MainThreadMessage";
import { useCourseChatSocket } from "./useCourseChatSocket";
import { useCourseChatState } from "./useCourseChatState";

type CourseChatTabProps = {
  courseId: string;
  currentUserId: string;
  canDeleteAnyMessage: boolean;
  requestedThreadId?: string;
  onRequestedThreadShown?: () => void;
};

export function CourseChatTab({
  courseId,
  currentUserId,
  canDeleteAnyMessage,
  requestedThreadId,
  onRequestedThreadShown,
}: CourseChatTabProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { data: currentUser } = useCurrentUser();
  const {
    openMessageId,
    page,
    requestedThreadId: pendingThreadId,
    setOpenMessage,
    setPage,
    showRequestedThread,
    toggleOpenMessage,
  } = useCourseChatState(requestedThreadId);

  const { data: messagesResponse, isLoading: isLoadingMessages } = useCourseChatMessages(
    courseId,
    page,
    pendingThreadId,
  );

  useEffect(() => {
    if (!pendingThreadId || !messagesResponse) return;

    cacheCourseChatMessagesPage(courseId, messagesResponse);
    showRequestedThread(messagesResponse.pagination.page);
    onRequestedThreadShown?.();
  }, [courseId, pendingThreadId, messagesResponse, showRequestedThread, onRequestedThreadShown]);
  const { data: chatUsers = [] } = useCourseChatUsers(courseId);
  const chatUsersById = useMemo(
    () => new Map(chatUsers.map((user) => [user.id, user])),
    [chatUsers],
  );
  const mentionableUsers = useMemo(
    () => chatUsers.filter((user) => user.id !== currentUserId),
    [chatUsers, currentUserId],
  );
  const messages = useMemo(() => messagesResponse?.data ?? [], [messagesResponse?.data]);

  const {
    data: repliesResponse,
    fetchNextPage: fetchNextRepliesPage,
    hasNextPage: hasMoreReplies,
    isFetchingNextPage: isFetchingMoreReplies,
    isLoading: isLoadingReplies,
  } = useInfiniteCourseChatReplies(openMessageId);
  const replies = useMemo(
    () => repliesResponse?.pages.flatMap((page) => page.data) ?? [],
    [repliesResponse?.pages],
  );

  const { mutate: createCourseChatMessage, isPending: isCreatingMessage } =
    useCreateCourseChatMessage(courseId);

  const handleMentioned = useCallback(() => {
    toast({
      description: (
        <span data-testid={COURSE_DISCUSSION_HANDLES.MENTION_TOAST}>
          {t("studentCourseView.courseChat.mentionedToast")}
        </span>
      ),
    });
  }, [t, toast]);

  useCourseChatSocket({ courseId, enabled: Boolean(courseId), onMentioned: handleMentioned });

  useEffect(() => {
    if (openMessageId && !messages.some((message) => message.id === openMessageId)) {
      setOpenMessage();
    }
  }, [openMessageId, messages, setOpenMessage]);

  const handleCreateMessage = (content: string, options: { onSuccess: () => void }) => {
    createCourseChatMessage(
      {
        content,
        mentionedUserIds: getMentionedUserIds(content, mentionableUsers),
      },
      { onSuccess: options.onSuccess },
    );
  };

  const handleCreateReply = (content: string, options: { onSuccess: () => void }) => {
    if (!openMessageId) return;

    createCourseChatMessage(
      {
        content,
        parentMessageId: openMessageId,
        mentionedUserIds: getMentionedUserIds(content, mentionableUsers),
      },
      { onSuccess: options.onSuccess },
    );
  };
  const mainFeedContent = match({ isLoadingMessages, hasMessages: messages.length > 0 })
    .with({ isLoadingMessages: true }, () => <MainFeedSkeleton />)
    .with({ hasMessages: true }, () =>
      messages.map((message) => (
        <MainThreadMessage
          key={message.id}
          message={message}
          isOpen={message.id === openMessageId}
          isRequested={message.id === pendingThreadId}
          isLoadingReplies={isLoadingReplies && message.id === openMessageId}
          hasMoreReplies={Boolean(hasMoreReplies)}
          isFetchingMoreReplies={isFetchingMoreReplies}
          replies={message.id === openMessageId ? replies : []}
          users={chatUsers}
          usersById={chatUsersById}
          mentionableUsers={mentionableUsers}
          currentUserId={currentUserId}
          canDeleteAnyMessage={canDeleteAnyMessage}
          isSendingReply={isCreatingMessage && message.id === openMessageId}
          onToggle={() => toggleOpenMessage(message.id)}
          onReplySubmit={handleCreateReply}
          onLoadMoreReplies={() => fetchNextRepliesPage()}
        />
      )),
    )
    .otherwise(() => (
      <EmptyState
        text={t("studentCourseView.courseChat.emptyThreads")}
        testId={COURSE_DISCUSSION_HANDLES.EMPTY_STATE}
      />
    ));

  const currentUserName = [currentUser?.firstName, currentUser?.lastName].filter(Boolean).join(" ");

  return (
    <div
      className="flex min-w-0 flex-col gap-y-mds-16"
      data-testid={COURSE_DISCUSSION_HANDLES.ROOT}
    >
      <CourseChatMessageForm
        users={mentionableUsers}
        placeholder={t("studentCourseView.courseChat.newThreadPlaceholder")}
        isSubmitting={isCreatingMessage}
        onSubmit={handleCreateMessage}
        submitLabel={t("studentCourseView.courseChat.publish")}
        leading={
          <UserAvatar
            className="size-10 shrink-0 bg-neutral-100 ring-1 ring-neutral-200"
            userName={currentUserName}
            profilePictureUrl={currentUser?.profilePictureUrl}
          />
        }
        formClassName="flex gap-x-mds-16 rounded-mds-card border border-mds-border bg-mds-bg-surface p-mds-16 md:p-mds-24"
        wrapperClassName="flex min-w-0 flex-1 flex-col gap-y-mds-12"
        textareaClassName={cn(courseChatFieldClassName, "min-h-24")}
        testIds={{
          form: COURSE_DISCUSSION_HANDLES.THREAD_FORM,
          input: COURSE_DISCUSSION_HANDLES.THREAD_INPUT,
          sendButton: COURSE_DISCUSSION_HANDLES.THREAD_SEND_BUTTON,
          mentionList: COURSE_DISCUSSION_HANDLES.THREAD_MENTION_LIST,
          mentionOption: COURSE_DISCUSSION_HANDLES.threadMentionOption,
        }}
      />

      {mainFeedContent}

      {messagesResponse?.pagination && messagesResponse.pagination.totalItems > 0 && (
        <Pagination
          totalItems={messagesResponse.pagination.totalItems}
          itemsPerPage={COURSE_CHAT_MESSAGES_PER_PAGE}
          currentPage={messagesResponse.pagination.page}
          canChangeItemsPerPage={false}
          onPageChange={setPage}
          testIds={{
            previous: COURSE_DISCUSSION_HANDLES.PAGINATION_PREVIOUS_BUTTON,
            next: COURSE_DISCUSSION_HANDLES.PAGINATION_NEXT_BUTTON,
            page: COURSE_DISCUSSION_HANDLES.paginationPageButton,
          }}
          className="rounded-mds-card border border-mds-border bg-mds-bg-surface px-3 py-2"
        />
      )}
    </div>
  );
}
