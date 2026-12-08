import { COURSE_ENROLLMENT } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { CourseChatUserMentionedEvent } from "src/events/course-chat/course-chat-user-mentioned.event";
import {
  courseChatMessages,
  outboxEvents,
  studentCourses,
  tenants,
  users,
} from "src/storage/schema";

import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createTenantFactory } from "../../../test/factory/tenant.factory";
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
import { dispatchOutbox } from "../../../test/helpers/wait-for-outbox";

import {
  COURSE_CHAT_ROLE_ACCESS,
  CROSS_TENANT_ACTIONS,
  CROSS_TENANT_REQUESTS,
} from "./course-chat-access.scenarios";

import type { UUIDType } from "src/common";

type CrossTenantAction = (typeof CROSS_TENANT_ACTIONS)[keyof typeof CROSS_TENANT_ACTIONS];

describe("Course chat access (e2e)", () => {
  let context: CourseChatE2EContext;
  let otherTenantIds: UUIDType[] = [];

  /** Creates a second organization with discussions switched on, plus a member who started a thread there. */
  const arrangeOtherOrganizationThread = async () => {
    const otherTenant = await createTenantFactory(context.dbAdmin).create();
    otherTenantIds.push(otherTenant.id);
    await context.runAsTenant(otherTenant.id, () =>
      createSettingsFactory(context.db).create({ userId: null }),
    );
    await arrangeCourseDiscussions(context, true, otherTenant.id);
    const otherMember = await arrangeCourseChatMember(context, {
      tenantId: otherTenant.id,
      tenantHost: otherTenant.host,
    });
    const otherCourse = await arrangeCourseChatCourse(context, [otherMember], otherTenant.id);
    const otherThread = await postCourseChatMessage(context, otherMember, otherCourse.id, {
      content: "Other organization thread",
    });

    return { otherTenant, otherMember, otherCourse, otherThread };
  };

  const sendCrossTenantRequest = (
    member: CourseChatMember,
    action: CrossTenantAction,
    target: { ownCourseId: UUIDType; otherCourseId: UUIDType; otherThreadId: UUIDType },
  ) => {
    const server = context.app.getHttpServer();

    return match(action)
      .with(CROSS_TENANT_ACTIONS.READ_THREADS, () =>
        request(server).get(`/api/course-chat/${target.otherCourseId}/messages`),
      )
      .with(CROSS_TENANT_ACTIONS.READ_MEMBERS, () =>
        request(server).get(`/api/course-chat/${target.otherCourseId}/users`),
      )
      .with(CROSS_TENANT_ACTIONS.READ_REPLIES, () =>
        request(server).get(`/api/course-chat/messages/${target.otherThreadId}/replies`),
      )
      .with(CROSS_TENANT_ACTIONS.REPLY, () =>
        request(server)
          .post(`/api/course-chat/${target.ownCourseId}/messages`)
          .send({ content: "Crossing organizations", parentMessageId: target.otherThreadId }),
      )
      .with(CROSS_TENANT_ACTIONS.REACT, () =>
        request(server)
          .post(`/api/course-chat/messages/${target.otherThreadId}/reactions`)
          .send({ reaction: "👍" }),
      )
      .with(CROSS_TENANT_ACTIONS.DELETE, () =>
        request(server).delete(`/api/course-chat/messages/${target.otherThreadId}`),
      )
      .with(CROSS_TENANT_ACTIONS.FOLLOW, () =>
        request(server).put(`/api/course-chat/messages/${target.otherThreadId}/follow`),
      )
      .exhaustive()
      .set("Cookie", member.cookie);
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
    for (const tenantId of otherTenantIds) {
      await context.dbAdmin.delete(tenants).where(eq(tenants.id, tenantId));
    }
    otherTenantIds = [];
  });

  afterAll(async () => {
    await context.app.close();
  });

  describe("roles", () => {
    it.each(COURSE_CHAT_ROLE_ACCESS)(
      "answers $startThreadStatus when an enrolled $roleSlug starts a thread",
      async ({ roleSlug, startThreadStatus, startThreadMessage }) => {
        const member = await arrangeCourseChatMember(context, { roleSlug });
        const course = await arrangeCourseChatCourse(context, [member]);

        const response = await request(context.app.getHttpServer())
          .post(`/api/course-chat/${course.id}/messages`)
          .set("Cookie", member.cookie)
          .send({ content: "Opening a thread" });

        expect({ status: response.status, message: response.body.message }).toEqual({
          status: startThreadStatus,
          message: startThreadMessage,
        });
      },
    );

    it.each(COURSE_CHAT_ROLE_ACCESS)(
      "answers $moderationStatus when an enrolled $roleSlug deletes a classmate's thread",
      async ({ roleSlug, moderationStatus, moderationMessage }) => {
        const classmate = await arrangeCourseChatMember(context);
        const member = await arrangeCourseChatMember(context, { roleSlug });
        const course = await arrangeCourseChatCourse(context, [classmate, member]);
        const thread = await postCourseChatMessage(context, classmate, course.id, {
          content: "Classmate's thread",
        });

        const response = await request(context.app.getHttpServer())
          .delete(`/api/course-chat/messages/${thread.id}`)
          .set("Cookie", member.cookie);

        expect({ status: response.status, message: response.body.message }).toEqual({
          status: moderationStatus,
          message: moderationMessage,
        });
      },
    );
  });

  describe("enrollment", () => {
    it("shuts a learner out once their enrollment is withdrawn", async () => {
      const author = await arrangeCourseChatMember(context);
      const learner = await arrangeCourseChatMember(context);
      const course = await arrangeCourseChatCourse(context, [author, learner]);
      await postCourseChatMessage(context, learner, course.id, { content: "Before leaving" });
      await context.runAsTenant(context.defaultTenantId, () =>
        context.db
          .update(studentCourses)
          .set({ status: COURSE_ENROLLMENT.NOT_ENROLLED })
          .where(
            and(
              eq(studentCourses.courseId, course.id),
              eq(studentCourses.studentId, learner.user.id),
            ),
          ),
      );

      const response = await request(context.app.getHttpServer())
        .get(`/api/course-chat/${course.id}/messages`)
        .set("Cookie", learner.cookie);

      expect({ status: response.status, message: response.body.message }).toEqual({
        status: 403,
        message: "courseChat.errors.notEnrolled",
      });
    });

    it("lists only members who are still enrolled and whose accounts are not deleted", async () => {
      const author = await arrangeCourseChatMember(context);
      const activeLearner = await arrangeCourseChatMember(context);
      const withdrawnLearner = await arrangeCourseChatMember(context);
      const deletedLearner = await arrangeCourseChatMember(context);
      const course = await arrangeCourseChatCourse(context, [
        author,
        activeLearner,
        withdrawnLearner,
        deletedLearner,
      ]);
      await context.runAsTenant(context.defaultTenantId, async () => {
        await context.db
          .update(studentCourses)
          .set({ status: COURSE_ENROLLMENT.NOT_ENROLLED })
          .where(eq(studentCourses.studentId, withdrawnLearner.user.id));
        await context.db
          .update(users)
          .set({ deletedAt: new Date().toISOString() })
          .where(eq(users.id, deletedLearner.user.id));
      });

      const response = await request(context.app.getHttpServer())
        .get(`/api/course-chat/${course.id}/users`)
        .set("Cookie", author.cookie)
        .expect(200);

      expect(response.body.data.map(({ id }: { id: UUIDType }) => id).sort()).toEqual(
        [author.user.id, activeLearner.user.id].sort(),
      );
    });
  });

  describe("organization isolation", () => {
    it.each(CROSS_TENANT_REQUESTS)(
      "refuses to $action in another organization's course",
      async ({ action, expectedStatus, expectedMessage }) => {
        const { otherCourse, otherThread } = await arrangeOtherOrganizationThread();
        const member = await arrangeCourseChatMember(context);
        const ownCourse = await arrangeCourseChatCourse(context, [member]);

        const response = await sendCrossTenantRequest(member, action, {
          ownCourseId: ownCourse.id,
          otherCourseId: otherCourse.id,
          otherThreadId: otherThread.id,
        });

        expect({ status: response.status, message: response.body.message }).toEqual({
          status: expectedStatus,
          message: expectedMessage,
        });
      },
    );

    it("leaves the other organization's thread untouched after refused requests", async () => {
      const { otherTenant, otherMember, otherCourse, otherThread } =
        await arrangeOtherOrganizationThread();
      const member = await arrangeCourseChatMember(context);
      const ownCourse = await arrangeCourseChatCourse(context, [member]);
      const target = {
        ownCourseId: ownCourse.id,
        otherCourseId: otherCourse.id,
        otherThreadId: otherThread.id,
      };

      for (const action of Object.values(CROSS_TENANT_ACTIONS)) {
        await sendCrossTenantRequest(member, action, target);
      }
      const response = await request(context.app.getHttpServer())
        .get(`/api/course-chat/${otherCourse.id}/messages`)
        .set("Referer", otherMember.tenantReferer)
        .set("Cookie", otherMember.cookie)
        .expect(200);

      const [storedThread] = await context.dbAdmin
        .select({ tenantId: courseChatMessages.tenantId })
        .from(courseChatMessages)
        .where(eq(courseChatMessages.id, otherThread.id));

      expect(storedThread).toEqual({ tenantId: otherTenant.id });
      expect(response.body.data).toEqual([
        expect.objectContaining({
          id: otherThread.id,
          content: "Other organization thread",
          deletedAt: null,
          reactions: [],
          replyCount: 0,
        }),
      ]);
    });

    it("ignores a mention of a user from another organization", async () => {
      const { otherMember } = await arrangeOtherOrganizationThread();
      const member = await arrangeCourseChatMember(context);
      const ownCourse = await arrangeCourseChatCourse(context, [member]);

      await postCourseChatMessage(context, member, ownCourse.id, {
        content: "Mentioning across organizations",
        mentionedUserIds: [otherMember.user.id],
      });
      await dispatchOutbox(context.app);
      const mentionEvents = await context.dbAdmin
        .select({ id: outboxEvents.id })
        .from(outboxEvents)
        .where(eq(outboxEvents.eventType, CourseChatUserMentionedEvent.name));
      const otherMemberNotifications = await request(context.app.getHttpServer())
        .get("/api/announcements/user/me")
        .query({ language: "en" })
        .set("Referer", otherMember.tenantReferer)
        .set("Cookie", otherMember.cookie)
        .expect(200);

      expect(mentionEvents).toEqual([]);
      expect(otherMemberNotifications.body.data).toEqual([]);
    });
  });
});
