import { COURSE_CHAT_SOCKET_EVENTS, getCourseChatRoom } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import request from "supertest";
import { match } from "ts-pattern";

import { CourseChatPresenceService } from "src/course-chat/course-chat-presence.service";

import {
  arrangeCourseChatCourse,
  arrangeCourseChatMember,
  arrangeCourseDiscussions,
  createCourseChatE2EContext,
  postCourseChatMessage,
  truncateCourseChatTables,
  type CourseChatE2EContext,
  type CourseChatMember,
} from "../../../test/helpers/course-chat";
import {
  connectCourseChatSocket,
  disconnectCourseChatSocket,
  flushSocket,
  isSocketInCourseChatRoom,
  joinCourseChat,
  joinCourseChatExpectingRejection,
  leaveCourseChat,
  listenOnLoopback,
  receivedEventsNamed,
  waitForSocketEvent,
  type CourseChatSocket,
} from "../../../test/helpers/course-chat-sockets";

import {
  COURSE_CHAT_JOIN_REJECTION_CAUSES,
  COURSE_CHAT_JOIN_REJECTIONS,
  COURSE_CHAT_ROOM_ACTIONS,
  COURSE_CHAT_ROOM_BROADCASTS,
} from "./course-chat-realtime.scenarios";

import type { UUIDType } from "src/common";

const referencesId = (id: UUIDType) => (payload: unknown) => JSON.stringify(payload).includes(id);

const isPresenceOf = (userId: UUIDType, isOnline: boolean) => (payload: unknown) =>
  Value.Check(
    Type.Object({ userId: Type.Literal(userId), isOnline: Type.Literal(isOnline) }),
    payload,
  );

describe("Course chat realtime delivery (e2e)", () => {
  let context: CourseChatE2EContext;
  let baseUrl: string;
  let openSockets: CourseChatSocket[] = [];

  const connect = async (member: CourseChatMember) => {
    const courseChatSocket = await connectCourseChatSocket(context.app, baseUrl, member);
    openSockets.push(courseChatSocket);

    return courseChatSocket;
  };

  const fetchMemberPresence = async (member: CourseChatMember, courseId: UUIDType) => {
    const response = await request(context.app.getHttpServer())
      .get(`/api/course-chat/${courseId}/users`)
      .set("Cookie", member.cookie)
      .expect(200);

    return response.body.data.map(({ id, isOnline }: { id: UUIDType; isOnline: boolean }) => ({
      id,
      isOnline,
    }));
  };

  const arrangeJoinedCourse = async () => {
    const author = await arrangeCourseChatMember(context);
    const listener = await arrangeCourseChatMember(context);
    const bystander = await arrangeCourseChatMember(context);
    const course = await arrangeCourseChatCourse(context, [author, listener]);
    const otherCourse = await arrangeCourseChatCourse(context, [bystander]);
    const listenerSocket = await connect(listener);
    const bystanderSocket = await connect(bystander);
    await joinCourseChat(listenerSocket, course.id);
    await joinCourseChat(bystanderSocket, otherCourse.id);

    return { author, listener, course, listenerSocket, bystanderSocket };
  };

  beforeAll(async () => {
    context = await createCourseChatE2EContext();
    baseUrl = await listenOnLoopback(context.app);
  });

  beforeEach(async () => {
    await truncateCourseChatTables(context);
    await arrangeCourseDiscussions(context, true);
  });

  afterEach(async () => {
    openSockets.forEach(({ socket }) => socket.disconnect());
    openSockets = [];
    await truncateCourseChatTables(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  describe("course room broadcasts", () => {
    it.each(COURSE_CHAT_ROOM_BROADCASTS)(
      "sends $event to the course room, and only there, when a member $action",
      async ({ action, event }) => {
        const { author, course, listenerSocket, bystanderSocket } = await arrangeJoinedCourse();
        const thread = await postCourseChatMessage(context, author, course.id, {
          content: "Thread under test",
        });

        const { messageId, expectedPayload } = await match(action)
          .with(COURSE_CHAT_ROOM_ACTIONS.START_THREAD, async () => ({
            messageId: thread.id,
            expectedPayload: {
              id: thread.id,
              courseId: course.id,
              content: "Thread under test",
              parentMessageId: null,
              user: { id: author.user.id },
            },
          }))
          .with(COURSE_CHAT_ROOM_ACTIONS.REPLY, async () => {
            const reply = await postCourseChatMessage(context, author, course.id, {
              content: "Reply under test",
              parentMessageId: thread.id,
            });

            return {
              messageId: reply.id,
              expectedPayload: {
                id: reply.id,
                courseId: course.id,
                content: "Reply under test",
                parentMessageId: thread.id,
              },
            };
          })
          .with(COURSE_CHAT_ROOM_ACTIONS.REACT, async () => {
            await request(context.app.getHttpServer())
              .post(`/api/course-chat/messages/${thread.id}/reactions`)
              .set("Cookie", author.cookie)
              .send({ reaction: "👍" })
              .expect(201);

            return {
              messageId: thread.id,
              expectedPayload: { courseId: course.id, messageId: thread.id },
            };
          })
          .with(COURSE_CHAT_ROOM_ACTIONS.DELETE, async () => {
            await request(context.app.getHttpServer())
              .delete(`/api/course-chat/messages/${thread.id}`)
              .set("Cookie", author.cookie)
              .expect(200);

            return {
              messageId: thread.id,
              expectedPayload: {
                courseId: course.id,
                messageId: thread.id,
                parentMessageId: null,
                removed: true,
                deletedAt: expect.any(String),
              },
            };
          })
          .exhaustive();

        const payload = await waitForSocketEvent(listenerSocket, event, referencesId(messageId));
        await flushSocket(bystanderSocket);

        expect(payload).toMatchObject(expectedPayload);
        expect(receivedEventsNamed(bystanderSocket, event)).toEqual([]);
      },
    );

    it("broadcasts a reaction without the reactor's own reaction flags", async () => {
      const { author, course, listenerSocket } = await arrangeJoinedCourse();
      const thread = await postCourseChatMessage(context, author, course.id, {
        content: "Thread under test",
      });

      await request(context.app.getHttpServer())
        .post(`/api/course-chat/messages/${thread.id}/reactions`)
        .set("Cookie", author.cookie)
        .send({ reaction: "👍" })
        .expect(201);
      const payload = await waitForSocketEvent(
        listenerSocket,
        COURSE_CHAT_SOCKET_EVENTS.MESSAGE_REACTIONS_UPDATED,
        referencesId(thread.id),
      );

      expect(payload).toEqual({ courseId: course.id, messageId: thread.id });
    });

    it("stops sending course events to a learner who left the course chat", async () => {
      const { author, course, listenerSocket } = await arrangeJoinedCourse();
      await leaveCourseChat(listenerSocket, course.id);

      await postCourseChatMessage(context, author, course.id, { content: "After leaving" });
      await flushSocket(listenerSocket);

      expect(
        receivedEventsNamed(listenerSocket, COURSE_CHAT_SOCKET_EVENTS.MESSAGE_CREATED),
      ).toEqual([]);
    });
  });

  describe("mentions", () => {
    it("delivers a mention to the learner's own channel without them joining the course chat", async () => {
      const author = await arrangeCourseChatMember(context);
      const mentionedLearner = await arrangeCourseChatMember(context);
      const course = await arrangeCourseChatCourse(context, [author, mentionedLearner]);
      const mentionedLearnerSocket = await connect(mentionedLearner);

      const thread = await postCourseChatMessage(context, author, course.id, {
        content: "Have a look",
        mentionedUserIds: [mentionedLearner.user.id],
      });
      const mention = await waitForSocketEvent(
        mentionedLearnerSocket,
        COURSE_CHAT_SOCKET_EVENTS.USER_MENTIONED,
      );
      await flushSocket(mentionedLearnerSocket);

      expect(mention).toMatchObject({
        courseId: course.id,
        message: { id: thread.id, content: "Have a look", user: { id: author.user.id } },
      });
      expect(
        receivedEventsNamed(mentionedLearnerSocket, COURSE_CHAT_SOCKET_EVENTS.MESSAGE_CREATED),
      ).toEqual([]);
    });
  });

  describe("joining", () => {
    it.each(COURSE_CHAT_JOIN_REJECTIONS)(
      "refuses to join the course chat when $cause",
      async ({ cause, expectedMessage }) => {
        const author = await arrangeCourseChatMember(context);
        const learner = await arrangeCourseChatMember(context);
        const arrangement = match(cause)
          .with(COURSE_CHAT_JOIN_REJECTION_CAUSES.NOT_ENROLLED, () => ({
            enrolledMembers: [author],
            namesCourse: true,
            discussionsEnabled: true,
          }))
          .with(COURSE_CHAT_JOIN_REJECTION_CAUSES.DISCUSSIONS_DISABLED, () => ({
            enrolledMembers: [author, learner],
            namesCourse: true,
            discussionsEnabled: false,
          }))
          .with(COURSE_CHAT_JOIN_REJECTION_CAUSES.COURSE_MISSING, () => ({
            enrolledMembers: [author, learner],
            namesCourse: false,
            discussionsEnabled: true,
          }))
          .exhaustive();
        const course = await arrangeCourseChatCourse(context, arrangement.enrolledMembers);
        await arrangeCourseDiscussions(context, arrangement.discussionsEnabled);
        const joinPayload = arrangement.namesCourse ? { courseId: course.id } : {};
        const learnerSocket = await connect(learner);

        const rejection = await joinCourseChatExpectingRejection(learnerSocket, joinPayload);

        expect(rejection).toBe(expectedMessage);
        expect(await isSocketInCourseChatRoom(context.app, learnerSocket, course.id)).toBe(false);
        expect(
          await context.app.get(CourseChatPresenceService).isOnline(course.id, learner.user.id),
        ).toBe(false);
      },
    );
  });

  describe("presence", () => {
    it("announces a learner who joins as online to the room and in the member list", async () => {
      const peer = await arrangeCourseChatMember(context);
      const learner = await arrangeCourseChatMember(context);
      const course = await arrangeCourseChatCourse(context, [peer, learner]);
      const peerSocket = await connect(peer);
      await joinCourseChat(peerSocket, course.id);
      const learnerSocket = await connect(learner);

      const acknowledgement = await joinCourseChat(learnerSocket, course.id);
      const presence = await waitForSocketEvent(
        peerSocket,
        COURSE_CHAT_SOCKET_EVENTS.USER_PRESENCE_CHANGED,
        isPresenceOf(learner.user.id, true),
      );

      expect(acknowledgement).toEqual({ success: true, room: getCourseChatRoom(course.id) });
      expect(presence).toEqual({ courseId: course.id, userId: learner.user.id, isOnline: true });
      expect(await fetchMemberPresence(peer, course.id)).toEqual(
        expect.arrayContaining([
          { id: peer.user.id, isOnline: true },
          { id: learner.user.id, isOnline: true },
        ]),
      );
    });

    it("keeps a learner online until their last open socket disconnects", async () => {
      const peer = await arrangeCourseChatMember(context);
      const learner = await arrangeCourseChatMember(context);
      const course = await arrangeCourseChatCourse(context, [peer, learner]);
      const peerSocket = await connect(peer);
      await joinCourseChat(peerSocket, course.id);
      const firstLearnerSocket = await connect(learner);
      const secondLearnerSocket = await connect(learner);
      await joinCourseChat(firstLearnerSocket, course.id);
      await joinCourseChat(secondLearnerSocket, course.id);

      await disconnectCourseChatSocket(context.app, firstLearnerSocket);
      const presenceWithOneSocketLeft = await fetchMemberPresence(peer, course.id);
      await disconnectCourseChatSocket(context.app, secondLearnerSocket);
      const offline = await waitForSocketEvent(
        peerSocket,
        COURSE_CHAT_SOCKET_EVENTS.USER_PRESENCE_CHANGED,
        isPresenceOf(learner.user.id, false),
      );
      await flushSocket(peerSocket);

      expect(presenceWithOneSocketLeft).toEqual(
        expect.arrayContaining([{ id: learner.user.id, isOnline: true }]),
      );
      expect(offline).toEqual({ courseId: course.id, userId: learner.user.id, isOnline: false });
      expect(
        receivedEventsNamed(peerSocket, COURSE_CHAT_SOCKET_EVENTS.USER_PRESENCE_CHANGED).filter(
          isPresenceOf(learner.user.id, false),
        ),
      ).toHaveLength(1);
      expect(await fetchMemberPresence(peer, course.id)).toEqual(
        expect.arrayContaining([{ id: learner.user.id, isOnline: false }]),
      );
    });

    it("takes a learner offline for the course when they leave its chat", async () => {
      const peer = await arrangeCourseChatMember(context);
      const learner = await arrangeCourseChatMember(context);
      const course = await arrangeCourseChatCourse(context, [peer, learner]);
      const peerSocket = await connect(peer);
      await joinCourseChat(peerSocket, course.id);
      const learnerSocket = await connect(learner);
      await joinCourseChat(learnerSocket, course.id);

      const acknowledgement = await leaveCourseChat(learnerSocket, course.id);
      const offline = await waitForSocketEvent(
        peerSocket,
        COURSE_CHAT_SOCKET_EVENTS.USER_PRESENCE_CHANGED,
        isPresenceOf(learner.user.id, false),
      );

      expect(acknowledgement).toEqual({ success: true });
      expect(offline).toEqual({ courseId: course.id, userId: learner.user.id, isOnline: false });
      expect(await isSocketInCourseChatRoom(context.app, learnerSocket, course.id)).toBe(false);
      expect(await fetchMemberPresence(peer, course.id)).toEqual(
        expect.arrayContaining([{ id: learner.user.id, isOnline: false }]),
      );
    });
  });
});
