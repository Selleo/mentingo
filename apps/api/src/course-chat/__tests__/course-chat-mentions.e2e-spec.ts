import { ANNOUNCEMENT_SOURCE_TYPES, DISCUSSION_NOTIFICATION_PREFERENCES } from "@repo/shared";
import request from "supertest";
import { match } from "ts-pattern";

import { EmailAdapter } from "src/common/emails/adapters/email.adapter";

import { deliverPendingAutomationEmails } from "../../../test/helpers/automation-emails";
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
import { DEFAULT_TEST_TENANT_HOST } from "../../../test/helpers/tenant-helpers";

import { MENTION_DELIVERIES, MENTION_PLACEMENTS } from "./course-chat-mentions.scenarios";

import type { EmailTestingAdapter } from "../../../test/helpers/test-email.adapter";

type CourseChatNotification = { title: string; content: string; sourceType: string };

describe("Course chat mentions (e2e)", () => {
  let context: CourseChatE2EContext;
  let emailAdapter: EmailTestingAdapter;

  const fullNameOf = ({ user }: CourseChatMember) => `${user.firstName} ${user.lastName}`;

  const fetchCourseChatNotifications = async (member: CourseChatMember) => {
    const response = await request(context.app.getHttpServer())
      .get("/api/announcements/user/me")
      .query({ language: "en" })
      .set("Cookie", member.cookie)
      .expect(200);
    const notifications: CourseChatNotification[] = response.body.data;

    return notifications.filter(
      ({ sourceType }) => sourceType === ANNOUNCEMENT_SOURCE_TYPES.COURSE_CHAT,
    );
  };

  const mentionEmailsTo = (member: CourseChatMember, courseTitle: string) =>
    emailAdapter
      .getAllEmails()
      .filter(
        (email) =>
          email.to === member.user.email &&
          email.subject === `You were mentioned in ${courseTitle}`,
      );

  const deliverMentionNotifications = () =>
    deliverPendingAutomationEmails(context.app, context.defaultTenantId);

  beforeAll(async () => {
    context = await createCourseChatE2EContext({ manualAutomationEmails: true });
    emailAdapter = context.app.get<EmailAdapter, EmailTestingAdapter>(EmailAdapter);
  });

  beforeEach(async () => {
    await truncateCourseChatTables(context);
    await arrangeCourseDiscussions(context, true);
    emailAdapter.clearEmails();
  });

  afterEach(async () => {
    await truncateCourseChatTables(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  it.each(MENTION_DELIVERIES)(
    "notifies a learner mentioned in $placement in the app and by email",
    async ({ placement, content }) => {
      const author = await arrangeCourseChatMember(context);
      const mentionedLearner = await arrangeCourseChatMember(context);
      const course = await arrangeCourseChatCourse(context, [author, mentionedLearner]);
      const parentMessageId = await match(placement)
        .with(MENTION_PLACEMENTS.THREAD, async () => undefined)
        .with(MENTION_PLACEMENTS.REPLY, async () => {
          const thread = await postCourseChatMessage(context, author, course.id, {
            content: "Opening question",
          });
          return thread.id;
        })
        .exhaustive();

      await postCourseChatMessage(context, author, course.id, {
        content,
        parentMessageId,
        mentionedUserIds: [mentionedLearner.user.id],
      });
      await deliverMentionNotifications();
      const [mentionEmail, ...otherMentionEmails] = mentionEmailsTo(mentionedLearner, course.title);

      expect(await fetchCourseChatNotifications(mentionedLearner)).toEqual([
        expect.objectContaining({
          title: `${fullNameOf(author)} mentioned you`,
          content: `In the course "${course.title}"`,
          sourceType: ANNOUNCEMENT_SOURCE_TYPES.COURSE_CHAT,
          sourceId: course.id,
        }),
      ]);
      expect(otherMentionEmails).toEqual([]);
      expect(mentionEmail?.text).toContain(content);
      expect(mentionEmail?.html).toContain(
        `${DEFAULT_TEST_TENANT_HOST}/course/${course.id}?tab=Discussion`,
      );
    },
  );

  it("keeps the in-app mention but sends no email when the learner switched mention emails off", async () => {
    const author = await arrangeCourseChatMember(context);
    const mentionedLearner = await arrangeCourseChatMember(context);
    const course = await arrangeCourseChatCourse(context, [author, mentionedLearner]);
    await request(context.app.getHttpServer())
      .patch("/api/settings/notifications")
      .set("Cookie", mentionedLearner.cookie)
      .send({ [DISCUSSION_NOTIFICATION_PREFERENCES.MENTION_EMAILS]: false })
      .expect(200);

    await postCourseChatMessage(context, author, course.id, {
      content: "Are you around?",
      mentionedUserIds: [mentionedLearner.user.id],
    });
    await deliverMentionNotifications();

    expect(await fetchCourseChatNotifications(mentionedLearner)).toHaveLength(1);
    expect(mentionEmailsTo(mentionedLearner, course.title)).toEqual([]);
  });

  it("notifies each enrolled learner once and never the author or people outside the course", async () => {
    const author = await arrangeCourseChatMember(context);
    const mentionedLearner = await arrangeCourseChatMember(context);
    const outsider = await arrangeCourseChatMember(context);
    const course = await arrangeCourseChatCourse(context, [author, mentionedLearner]);

    await postCourseChatMessage(context, author, course.id, {
      content: "Calling everyone",
      mentionedUserIds: [
        mentionedLearner.user.id,
        mentionedLearner.user.id,
        author.user.id,
        outsider.user.id,
      ],
    });
    await deliverMentionNotifications();

    expect({
      mentionedLearner: {
        notifications: (await fetchCourseChatNotifications(mentionedLearner)).length,
        emails: mentionEmailsTo(mentionedLearner, course.title).length,
      },
      author: {
        notifications: (await fetchCourseChatNotifications(author)).length,
        emails: mentionEmailsTo(author, course.title).length,
      },
      outsider: {
        notifications: (await fetchCourseChatNotifications(outsider)).length,
        emails: mentionEmailsTo(outsider, course.title).length,
      },
    }).toEqual({
      mentionedLearner: { notifications: 1, emails: 1 },
      author: { notifications: 0, emails: 0 },
      outsider: { notifications: 0, emails: 0 },
    });
  });
});
