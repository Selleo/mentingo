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
import { Pagination } from "~/components/Pagination/Pagination";
import { Card, CardContent } from "~/components/ui/card";
import { useToast } from "~/components/ui/use-toast";

import { COURSE_DISCUSSION_HANDLES } from "../../../../../e2e/data/courses/handles";

import { CourseChatMessageForm } from "./CourseChatMessageForm";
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

  return (
    <Card
      className="overflow-visible border-neutral-200 shadow-mds-drop"
      data-testid={COURSE_DISCUSSION_HANDLES.ROOT}
    >
      <CardContent className="bg-neutral-50 p-0">
        <div className="flex min-h-96 min-w-0 flex-col">
          <div className="flex flex-1 flex-col gap-3 px-3 py-4 md:px-5">{mainFeedContent}</div>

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
              className="border-t border-neutral-200 bg-background px-3 py-2"
            />
          )}

          <CourseChatMessageForm
            users={mentionableUsers}
            placeholder={t("studentCourseView.courseChat.newThreadPlaceholder")}
            isSubmitting={isCreatingMessage}
            onSubmit={handleCreateMessage}
            formClassName="border-t border-neutral-200 bg-background p-3 md:px-5"
            wrapperClassName="flex flex-col gap-1.5 rounded-lg border border-neutral-200 bg-background p-1.5 shadow-mds-drop transition focus-within:border-primary-300 focus-within:ring-2 focus-within:ring-primary-100"
            textareaClassName="min-h-6 resize-none overflow-hidden border-0 px-1 py-0.5 text-sm leading-5 shadow-none focus-visible:ring-0"
            testIds={{
              form: COURSE_DISCUSSION_HANDLES.THREAD_FORM,
              input: COURSE_DISCUSSION_HANDLES.THREAD_INPUT,
              sendButton: COURSE_DISCUSSION_HANDLES.THREAD_SEND_BUTTON,
              mentionList: COURSE_DISCUSSION_HANDLES.THREAD_MENTION_LIST,
              mentionOption: COURSE_DISCUSSION_HANDLES.threadMentionOption,
            }}
          />
        </div>
      </CardContent>
    </Card>
  );
}
