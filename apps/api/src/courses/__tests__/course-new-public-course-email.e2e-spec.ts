import {
  AUTOMATION_EVENT_KINDS,
  AUTOMATION_STATUSES,
  COURSE_STATUSES,
  SUPPORTED_LANGUAGES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";

import { DefaultAutomationSetupService } from "src/automation-execution/services/default-automation-setup.service";
import { EmailAdapter } from "src/common/emails/adapters/email.adapter";
import { UpdateCourseEvent } from "src/events";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { automations } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { deliverPendingAutomationEmails } from "../../../test/helpers/automation-emails";
import { createCourseAuthoringHelpers } from "../../../test/helpers/course-authoring";
import { createCourseEnrollmentHelpers } from "../../../test/helpers/course-enrollment";
import { truncateAllTables } from "../../../test/helpers/test-helpers";

import {
  NEW_PUBLIC_COURSE_SUBJECT_PREFIX,
  STATUS_CHANGES_WITHOUT_EMAIL,
} from "./course-new-public-course-email.scenarios";

import type { EmailTestingAdapter } from "../../../test/helpers/test-email.adapter";
import type { INestApplication } from "@nestjs/common";
import type { CourseStatus } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";

const cacheManagerMock = { get: jest.fn(), set: jest.fn(), del: jest.fn() };

describe("New public course emails (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let defaultTenantId: UUIDType;
  let runInTenant: <T>(fn: () => Promise<T>) => Promise<T>;
  let emailAdapter: EmailTestingAdapter;
  let enrollmentHelpers: ReturnType<typeof createCourseEnrollmentHelpers>;
  let authoringHelpers: ReturnType<typeof createCourseAuthoringHelpers>;

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      manualAutomationEmails: true,
      customProviders: [{ provide: "CACHE_MANAGER", useValue: cacheManagerMock }],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    defaultTenantId = e2e.defaultTenantId;
    runInTenant = (fn) => e2e.runAsTenant(e2e.defaultTenantId, fn);
    emailAdapter = app.get(EmailAdapter) as EmailTestingAdapter;
    enrollmentHelpers = createCourseEnrollmentHelpers({ app, db, runInTenant });
    authoringHelpers = createCourseAuthoringHelpers({ db, runInTenant });
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await runInTenant(() => truncateAllTables(dbAdmin, db));
    emailAdapter.clearEmails();

    Object.values(cacheManagerMock).forEach((mock) => mock.mockReset());
    cacheManagerMock.get.mockResolvedValue("");
    cacheManagerMock.set.mockResolvedValue("");
  });

  const setNewPublicCourseAutomationStatus = (
    status: (typeof AUTOMATION_STATUSES)[keyof typeof AUTOMATION_STATUSES],
  ) =>
    runInTenant(async () => {
      await app.get(DefaultAutomationSetupService).ensureTenantDefaultAutomations();
      await db
        .update(automations)
        .set({ status })
        .where(eq(automations.builtInKey, AUTOMATION_EVENT_KINDS.NEW_PUBLIC_COURSE));
    });

  const findNewPublicCourseAutomationStatus = () =>
    runInTenant(async () => {
      await app.get(DefaultAutomationSetupService).ensureTenantDefaultAutomations();
      const [automation] = await db
        .select({ status: automations.status })
        .from(automations)
        .where(eq(automations.builtInKey, AUTOMATION_EVENT_KINDS.NEW_PUBLIC_COURSE));

      return automation?.status;
    });

  const arrangeAdminCourse = async (status: CourseStatus = COURSE_STATUSES.DRAFT) => {
    const admin = await enrollmentHelpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
    const course = await authoringHelpers.arrangeCourse({
      authorId: admin.user.id,
      status,
      title: "Cyber hygiene basics",
    });

    return { admin, course };
  };

  const changeCourseStatus = (courseId: UUIDType, status: CourseStatus, cookies: string) =>
    request(app.getHttpServer())
      .patch(`/api/course/${courseId}`)
      .set("x-playwright-test", "true")
      .set("Cookie", cookies)
      .send({ language: SUPPORTED_LANGUAGES.EN, status })
      .expect(200);

  const changeCoursesStatusInBulk = (ids: UUIDType[], status: CourseStatus, cookies: string) =>
    request(app.getHttpServer())
      .patch("/api/course/bulk/status")
      .set("Cookie", cookies)
      .send({ ids, status })
      .expect(200);

  const changeCoursesArchived = (ids: UUIDType[], isArchived: boolean, cookies: string) =>
    request(app.getHttpServer())
      .patch("/api/course/bulk/archive")
      .set("Cookie", cookies)
      .send({ ids, isArchived })
      .expect(200);

  const deliverEmails = () => deliverPendingAutomationEmails(app, defaultTenantId);

  const newPublicCourseEmails = () =>
    emailAdapter
      .getAllEmails()
      .filter((email) => email.subject?.startsWith(NEW_PUBLIC_COURSE_SUBJECT_PREFIX));

  it("is disabled until an administrator turns it on", async () => {
    expect(await findNewPublicCourseAutomationStatus()).toBe(AUTOMATION_STATUSES.DISABLED);

    await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const { admin, course } = await arrangeAdminCourse();

    await changeCourseStatus(course.id, COURSE_STATUSES.PUBLISHED, admin.cookies);
    await deliverEmails();

    expect(newPublicCourseEmails()).toHaveLength(0);
  });

  it("emails learners about a course published while disabled once it is published again after enabling", async () => {
    await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
    const { admin, course } = await arrangeAdminCourse();

    await changeCourseStatus(course.id, COURSE_STATUSES.PUBLISHED, admin.cookies);
    await deliverEmails();
    await setNewPublicCourseAutomationStatus(AUTOMATION_STATUSES.ENABLED);
    await changeCourseStatus(course.id, COURSE_STATUSES.PRIVATE, admin.cookies);
    await changeCourseStatus(course.id, COURSE_STATUSES.PUBLISHED, admin.cookies);
    await deliverEmails();

    expect(newPublicCourseEmails()).toHaveLength(1);
  });

  describe("when enabled", () => {
    beforeEach(async () => {
      await setNewPublicCourseAutomationStatus(AUTOMATION_STATUSES.ENABLED);
    });

    it("emails learners, but not the publisher, when a draft course is published", async () => {
      const student = await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const { admin, course } = await arrangeAdminCourse();

      await changeCourseStatus(course.id, COURSE_STATUSES.PUBLISHED, admin.cookies);
      await deliverEmails();

      const emails = newPublicCourseEmails();

      expect(emails).toHaveLength(1);
      expect(emails[0]).toMatchObject({
        to: student.email,
        subject: `${NEW_PUBLIC_COURSE_SUBJECT_PREFIX}Cyber hygiene basics`,
      });
      expect(emails[0].text?.replace(/\s+/g, " ")).toContain(`/course/${course.id}`);
    });

    it("does not email course authors", async () => {
      const student = await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
      await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      const { admin, course } = await arrangeAdminCourse();

      await changeCourseStatus(course.id, COURSE_STATUSES.PUBLISHED, admin.cookies);
      await deliverEmails();

      expect(newPublicCourseEmails().map(({ to }) => to)).toEqual([student.email]);
    });

    it("emails learners when a published course is unarchived", async () => {
      const student = await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const admin = await enrollmentHelpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const course = await authoringHelpers.arrangeCourse({
        authorId: admin.user.id,
        status: COURSE_STATUSES.PUBLISHED,
        isArchived: true,
        title: "Cyber hygiene basics",
      });

      await changeCoursesArchived([course.id], false, admin.cookies);
      await deliverEmails();

      expect(newPublicCourseEmails().map(({ to }) => to)).toEqual([student.email]);
    });

    it("does not email learners when an archived course is published", async () => {
      await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const admin = await enrollmentHelpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN);
      const course = await authoringHelpers.arrangeCourse({
        authorId: admin.user.id,
        status: COURSE_STATUSES.DRAFT,
        isArchived: true,
      });

      await changeCoursesStatusInBulk([course.id], COURSE_STATUSES.PUBLISHED, admin.cookies);
      await deliverEmails();

      expect(newPublicCourseEmails()).toHaveLength(0);
    });

    it("does not email learners when the previous course state is unknown", async () => {
      await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const { admin, course } = await arrangeAdminCourse(COURSE_STATUSES.PUBLISHED);

      await runInTenant(() =>
        app.get(OutboxPublisher).publish(
          new UpdateCourseEvent({
            courseId: course.id,
            actor: {
              userId: admin.user.id,
              email: admin.user.email,
              roleSlugs: [SYSTEM_ROLE_SLUGS.ADMIN],
              permissions: [],
              tenantId: defaultTenantId,
            },
            previousCourseData: null,
            updatedCourseData: {
              id: course.id,
              status: COURSE_STATUSES.PUBLISHED,
              isArchived: false,
            },
          }),
        ),
      );
      await deliverEmails();

      expect(newPublicCourseEmails()).toHaveLength(0);
    });

    it("emails learners only once when the same course is published again", async () => {
      await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const { admin, course } = await arrangeAdminCourse();

      await changeCourseStatus(course.id, COURSE_STATUSES.PUBLISHED, admin.cookies);
      await deliverEmails();
      await changeCourseStatus(course.id, COURSE_STATUSES.PRIVATE, admin.cookies);
      await changeCourseStatus(course.id, COURSE_STATUSES.PUBLISHED, admin.cookies);
      await deliverEmails();

      expect(newPublicCourseEmails()).toHaveLength(1);
    });

    it.each(STATUS_CHANGES_WITHOUT_EMAIL)(
      "does not email learners when a course goes from $from to $to",
      async ({ from, to }) => {
        await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
        const { admin, course } = await arrangeAdminCourse(from);

        await changeCourseStatus(course.id, to, admin.cookies);
        await deliverEmails();

        expect(newPublicCourseEmails()).toHaveLength(0);
      },
    );

    it("emails learners about every course published in bulk", async () => {
      const student = await enrollmentHelpers.arrangeUser(SYSTEM_ROLE_SLUGS.STUDENT);
      const { admin, course } = await arrangeAdminCourse();
      const secondCourse = await authoringHelpers.arrangeCourse({
        authorId: admin.user.id,
        status: COURSE_STATUSES.PRIVATE,
        title: "Phishing awareness",
      });

      await changeCoursesStatusInBulk(
        [course.id, secondCourse.id],
        COURSE_STATUSES.PUBLISHED,
        admin.cookies,
      );
      await deliverEmails();

      expect(
        newPublicCourseEmails()
          .map(({ to, subject }) => ({ to, subject }))
          .sort((left, right) => (left.subject ?? "").localeCompare(right.subject ?? "")),
      ).toEqual([
        { to: student.email, subject: `${NEW_PUBLIC_COURSE_SUBJECT_PREFIX}Cyber hygiene basics` },
        { to: student.email, subject: `${NEW_PUBLIC_COURSE_SUBJECT_PREFIX}Phishing awareness` },
      ]);
    });
  });
});
