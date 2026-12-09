import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { courseChatMessages, courseChatThreads } from "src/storage/schema";

import {
  arrangeCourseChatCourse,
  arrangeCourseChatMember,
  arrangeCourseDiscussions,
  arrangeMessageCreatedAt,
  createCourseChatE2EContext,
  fetchCourseChatThreads,
  postCourseChatMessage,
  truncateCourseChatTables,
  type CourseChatE2EContext,
  type CourseChatMember,
} from "../../../test/helpers/course-chat";

import {
  ARCHIVED_THREAD_REQUESTS,
  AROUND_MESSAGE_PAGES,
  AROUND_MESSAGE_PER_PAGE,
  AROUND_MESSAGE_REQUESTED_PAGE,
  AROUND_MESSAGE_TARGETS,
  AROUND_MESSAGE_THREAD_COUNT,
  THREAD_ACTIONS,
  UNAVAILABLE_FOLLOW_REQUESTS,
  UNAVAILABLE_FOLLOW_TARGETS,
} from "./course-chat-threads.scenarios";

import type { UUIDType } from "src/common";
import type { CourseChatMessageResponse } from "src/course-chat/schemas/course-chat.schema";

type ThreadAction = (typeof THREAD_ACTIONS)[keyof typeof THREAD_ACTIONS];

const MINUTE_IN_MS = 60_000;

describe("Course chat threads (e2e)", () => {
  let context: CourseChatE2EContext;

  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * MINUTE_IN_MS);

  const sendThreadAction = (
    member: CourseChatMember,
    action: ThreadAction,
    courseId: UUIDType,
    messageId: UUIDType,
  ) => {
    const server = context.app.getHttpServer();

    return match(action)
      .with(THREAD_ACTIONS.READ_REPLIES, () =>
        request(server).get(`/api/course-chat/messages/${messageId}/replies`),
      )
      .with(THREAD_ACTIONS.REPLY, () =>
        request(server)
          .post(`/api/course-chat/${courseId}/messages`)
          .send({ content: "Reply attempt", parentMessageId: messageId }),
      )
      .with(THREAD_ACTIONS.REACT, () =>
        request(server)
          .post(`/api/course-chat/messages/${messageId}/reactions`)
          .send({ reaction: "👍" }),
      )
      .with(THREAD_ACTIONS.DELETE, () =>
        request(server).delete(`/api/course-chat/messages/${messageId}`),
      )
      .with(THREAD_ACTIONS.FOLLOW, () =>
        request(server).put(`/api/course-chat/messages/${messageId}/follow`),
      )
      .with(THREAD_ACTIONS.UNFOLLOW, () =>
        request(server).delete(`/api/course-chat/messages/${messageId}/follow`),
      )
      .exhaustive()
      .set("Cookie", member.cookie);
  };

  const deleteMessage = (member: CourseChatMember, messageId: UUIDType) =>
    request(context.app.getHttpServer())
      .delete(`/api/course-chat/messages/${messageId}`)
      .set("Cookie", member.cookie)
      .expect(200);

  const react = (member: CourseChatMember, messageId: UUIDType, reaction: string) =>
    request(context.app.getHttpServer())
      .post(`/api/course-chat/messages/${messageId}/reactions`)
      .set("Cookie", member.cookie)
      .send({ reaction })
      .expect(201);

  const archiveThreadOf = (messageId: UUIDType) =>
    context.runAsTenant(context.defaultTenantId, async () => {
      const [message] = await context.db
        .select({ threadId: courseChatMessages.threadId })
        .from(courseChatMessages)
        .where(eq(courseChatMessages.id, messageId));

      await context.db
        .update(courseChatThreads)
        .set({ archived: true })
        .where(eq(courseChatThreads.id, message?.threadId ?? messageId));
    });

  const findThread = (threads: CourseChatMessageResponse[], threadId: UUIDType) =>
    threads.find(({ id }) => id === threadId);

  const arrangeDiscussion = async (memberCount: number) => {
    const members: CourseChatMember[] = [];
    for (let index = 0; index < memberCount; index++) {
      members.push(await arrangeCourseChatMember(context));
    }
    const course = await arrangeCourseChatCourse(context, members);

    return { members, course };
  };

  beforeAll(async () => {
    context = await createCourseChatE2EContext();
  });

  beforeEach(async () => {
    await truncateCourseChatTables(context);
    await arrangeCourseDiscussions(context, true);
  });

  afterEach(async () => {
    await truncateCourseChatTables(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  describe("jumping to a message", () => {
    it.each(AROUND_MESSAGE_PAGES)(
      "opens the page that holds $description",
      async ({ target, threadIndex, expectedPage, expectedThreadIndexes }) => {
        const {
          members: [learner],
          course,
        } = await arrangeDiscussion(1);
        const threadIds: UUIDType[] = [];
        for (let index = 0; index < AROUND_MESSAGE_THREAD_COUNT; index++) {
          const thread = await postCourseChatMessage(context, learner, course.id, {
            content: `Thread ${index}`,
          });
          await arrangeMessageCreatedAt(context, thread.id, minutesAgo(10 - index));
          threadIds.push(thread.id);
        }
        const reply = await postCourseChatMessage(context, learner, course.id, {
          content: "Reply in the oldest thread",
          parentMessageId: threadIds[0],
        });
        const aroundMessageId = match(target)
          .with(AROUND_MESSAGE_TARGETS.THREAD, () => threadIds[threadIndex])
          .with(AROUND_MESSAGE_TARGETS.REPLY, () => reply.id)
          .with(AROUND_MESSAGE_TARGETS.UNKNOWN, () => randomUUID())
          .exhaustive();

        const response = await request(context.app.getHttpServer())
          .get(`/api/course-chat/${course.id}/messages`)
          .query({
            aroundMessageId,
            page: AROUND_MESSAGE_REQUESTED_PAGE,
            perPage: AROUND_MESSAGE_PER_PAGE,
          })
          .set("Cookie", learner.cookie)
          .expect(200);

        expect(response.body.pagination).toEqual({
          page: expectedPage,
          perPage: AROUND_MESSAGE_PER_PAGE,
          totalItems: AROUND_MESSAGE_THREAD_COUNT,
        });
        expect(response.body.data.map(({ id }: { id: UUIDType }) => id)).toEqual(
          expectedThreadIndexes.map((index) => threadIds[index]),
        );
      },
    );
  });

  describe("deleting threads and replies", () => {
    it("keeps a deleted thread that still has replies as an empty placeholder", async () => {
      const {
        members: [author, peer],
        course,
      } = await arrangeDiscussion(2);
      const thread = await postCourseChatMessage(context, author, course.id, {
        content: "Soon deleted",
      });
      await react(peer, thread.id, "👍");
      const reply = await postCourseChatMessage(context, peer, course.id, {
        content: "Still relevant",
        parentMessageId: thread.id,
      });

      await deleteMessage(author, thread.id);
      const threads = await fetchCourseChatThreads(context, peer, course.id);

      expect(threads).toHaveLength(1);
      expect(findThread(threads, thread.id)).toMatchObject({
        content: "",
        deletedAt: expect.any(String),
        reactions: [],
        replyCount: 1,
        latestReply: { id: reply.id, content: "Still relevant" },
      });
    });

    it("drops a deleted thread from the list once its last reply is deleted", async () => {
      const {
        members: [author, peer],
        course,
      } = await arrangeDiscussion(2);
      const thread = await postCourseChatMessage(context, author, course.id, {
        content: "Soon deleted",
      });
      const reply = await postCourseChatMessage(context, peer, course.id, {
        content: "Last reply",
        parentMessageId: thread.id,
      });
      await deleteMessage(author, thread.id);

      const replyDeletion = await deleteMessage(peer, reply.id);
      const threads = await fetchCourseChatThreads(context, peer, course.id);

      expect(replyDeletion.body.data).toEqual({
        courseId: course.id,
        messageId: reply.id,
        parentMessageId: thread.id,
        removed: true,
        deletedAt: expect.any(String),
      });
      expect(threads).toEqual([]);
    });

    it("falls back to the previous reply as the latest one when the newest reply is deleted", async () => {
      const {
        members: [author, peer],
        course,
      } = await arrangeDiscussion(2);
      const thread = await postCourseChatMessage(context, author, course.id, {
        content: "Question",
      });
      const earlierReply = await postCourseChatMessage(context, author, course.id, {
        content: "Earlier reply",
        parentMessageId: thread.id,
      });
      const newestReply = await postCourseChatMessage(context, peer, course.id, {
        content: "Newest reply",
        parentMessageId: thread.id,
      });
      await arrangeMessageCreatedAt(context, earlierReply.id, minutesAgo(2));
      await arrangeMessageCreatedAt(context, newestReply.id, minutesAgo(1));

      await deleteMessage(peer, newestReply.id);
      const threads = await fetchCourseChatThreads(context, author, course.id);

      expect(findThread(threads, thread.id)).toMatchObject({
        replyCount: 1,
        latestReply: { id: earlierReply.id, content: "Earlier reply" },
        replyParticipants: [{ id: author.user.id }],
      });
    });
  });

  describe("thread summaries", () => {
    it("shows the three most recent repliers as participants, newest first", async () => {
      const {
        members: [author, ...repliers],
        course,
      } = await arrangeDiscussion(5);
      const thread = await postCourseChatMessage(context, author, course.id, {
        content: "Who is in?",
      });
      for (const [index, replier] of repliers.entries()) {
        const reply = await postCourseChatMessage(context, replier, course.id, {
          content: `Reply ${index}`,
          parentMessageId: thread.id,
        });
        await arrangeMessageCreatedAt(context, reply.id, minutesAgo(repliers.length - index));
      }

      const threads = await fetchCourseChatThreads(context, author, course.id);

      expect(findThread(threads, thread.id)).toMatchObject({
        replyCount: 4,
        replyParticipants: [repliers[3], repliers[2], repliers[1]].map(({ user }) => ({
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
        })),
      });
    });

    it("tells each viewer which reactions on threads and latest replies are their own", async () => {
      const {
        members: [author, peer],
        course,
      } = await arrangeDiscussion(2);
      const thread = await postCourseChatMessage(context, author, course.id, {
        content: "React here",
      });
      const reply = await postCourseChatMessage(context, peer, course.id, {
        content: "And here",
        parentMessageId: thread.id,
      });
      await react(author, thread.id, "👍");
      await react(peer, thread.id, "👍");
      await react(peer, thread.id, "🎉");
      await react(author, reply.id, "❤️");

      const authorView = findThread(
        await fetchCourseChatThreads(context, author, course.id),
        thread.id,
      );
      const peerView = findThread(
        await fetchCourseChatThreads(context, peer, course.id),
        thread.id,
      );

      expect(authorView).toMatchObject({
        reactions: [
          { reaction: "🎉", count: 1, reactedByCurrentUser: false },
          { reaction: "👍", count: 2, reactedByCurrentUser: true },
        ],
        latestReply: { reactions: [{ reaction: "❤️", count: 1, reactedByCurrentUser: true }] },
      });
      expect(peerView).toMatchObject({
        reactions: [
          { reaction: "🎉", count: 1, reactedByCurrentUser: true },
          { reaction: "👍", count: 2, reactedByCurrentUser: true },
        ],
        latestReply: { reactions: [{ reaction: "❤️", count: 1, reactedByCurrentUser: false }] },
      });
    });

    it("makes a learner follow a thread once they reply to it", async () => {
      const {
        members: [author, replier],
        course,
      } = await arrangeDiscussion(2);
      const thread = await postCourseChatMessage(context, author, course.id, {
        content: "Follow me",
      });
      const followedBeforeReplying = findThread(
        await fetchCourseChatThreads(context, replier, course.id),
        thread.id,
      )?.isFollowing;

      await postCourseChatMessage(context, replier, course.id, {
        content: "Replying",
        parentMessageId: thread.id,
      });
      const followedAfterReplying = findThread(
        await fetchCourseChatThreads(context, replier, course.id),
        thread.id,
      )?.isFollowing;

      expect({ followedBeforeReplying, followedAfterReplying }).toEqual({
        followedBeforeReplying: false,
        followedAfterReplying: true,
      });
    });
  });

  describe("unavailable threads", () => {
    it("hides an archived thread from the thread list", async () => {
      const {
        members: [learner],
        course,
      } = await arrangeDiscussion(1);
      const archivedThread = await postCourseChatMessage(context, learner, course.id, {
        content: "Archived",
      });
      const activeThread = await postCourseChatMessage(context, learner, course.id, {
        content: "Active",
      });
      await archiveThreadOf(archivedThread.id);

      const threads = await fetchCourseChatThreads(context, learner, course.id);

      expect(threads.map(({ id }) => id)).toEqual([activeThread.id]);
    });

    it.each(ARCHIVED_THREAD_REQUESTS)(
      "refuses to $action when the thread is archived",
      async ({ action, expectedStatus, expectedMessage }) => {
        const {
          members: [learner],
          course,
        } = await arrangeDiscussion(1);
        const thread = await postCourseChatMessage(context, learner, course.id, {
          content: "Archived",
        });
        await archiveThreadOf(thread.id);

        const response = await sendThreadAction(learner, action, course.id, thread.id);

        expect({ status: response.status, message: response.body.message }).toEqual({
          status: expectedStatus,
          message: expectedMessage,
        });
      },
    );

    it.each(UNAVAILABLE_FOLLOW_REQUESTS)(
      "refuses to $action when it is $target",
      async ({ action, target }) => {
        const {
          members: [learner, peer],
          course,
        } = await arrangeDiscussion(2);
        const thread = await postCourseChatMessage(context, learner, course.id, {
          content: "Thread",
        });
        const messageId = await match(target)
          .with(UNAVAILABLE_FOLLOW_TARGETS.DELETED_THREAD, async () => {
            await deleteMessage(learner, thread.id);
            return thread.id;
          })
          .with(UNAVAILABLE_FOLLOW_TARGETS.MISSING_MESSAGE, async () => randomUUID())
          .exhaustive();

        const response = await sendThreadAction(peer, action, course.id, messageId);

        expect({ status: response.status, message: response.body.message }).toEqual({
          status: 404,
          message: "courseChat.errors.messageNotFound",
        });
      },
    );
  });
});
