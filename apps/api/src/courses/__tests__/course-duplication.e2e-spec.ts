import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";

import { COURSE_DUPLICATION_SOCKET, COURSE_DUPLICATION_STATUS } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { match } from "ts-pattern";

import { BunnyStreamService } from "src/bunny/bunnyStream.service";
import { CourseDuplicatedEvent } from "src/events";
import { OUTBOX_STATUSES } from "src/outbox/outbox.types";
import { S3Service } from "src/s3/s3.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import {
  certificates,
  chapters,
  courses,
  learningPathCourses,
  lessons,
  outboxEvents,
  studentCourses,
  studentLessonProgress,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createCertificateFactory } from "../../../test/factory/certificate.factory";
import { createLearningPathCourseFactory } from "../../../test/factory/learning-path-course.factory";
import { createLearningPathFactory } from "../../../test/factory/learningPath.factory";
import { createStudentCourseFactory } from "../../../test/factory/student-course.factory";
import { createStudentLessonProgressFactory } from "../../../test/factory/student-lesson-progress.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import {
  connectCourseChatSocket,
  listenOnLoopback,
  receivedEventsNamed,
  waitForSocketEvent,
} from "../../../test/helpers/course-chat-sockets";
import {
  duplicateCourseAndWait,
  requestCourseDuplication,
  waitForCourseDuplicationJob,
} from "../../../test/helpers/course-duplication";
import {
  COURSE_SHARING_TABLES,
  createGlobalSettingsForTenants,
  createSourceCourse,
  createTenantHttpClient,
  prepareSharingTenants,
  SHARING_ADMIN_PASSWORD,
  signInAsTenantAdmin,
} from "../../../test/helpers/course-sharing";
import { cookieFor, truncateTables } from "../../../test/helpers/test-helpers";

import {
  ALLOWED_DUPLICATION_CASES,
  DUPLICATING_ACTORS,
  LEARNER_RECORD_CASES,
  LEARNER_RECORDS,
  REFUSED_DUPLICATION_CASES,
  SOURCE_COURSE_AUTHORS,
  TRANSLATED_SOURCE_COURSE,
} from "./course-duplication.scenarios";

import type {
  DuplicatingActor,
  LearnerRecord,
  SourceCourseAuthor,
} from "./course-duplication.scenarios";
import type { UserWithCredentials } from "../../../test/factory/user.factory";
import type { CourseChatSocket } from "../../../test/helpers/course-chat-sockets";
import type {
  RunAsTenant,
  SharingTenant,
  SourceCourse,
  TenantHttpClient,
} from "../../../test/helpers/course-sharing";
import type { INestApplication } from "@nestjs/common";
import type { CourseDuplicationStatus } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";

const COURSE_DUPLICATION_TABLES: Parameters<typeof truncateTables>[1] = [
  ...COURSE_SHARING_TABLES,
  "certificates",
];

const s3ServiceMock = {
  copyFile: jest.fn(),
  deleteFile: jest.fn(),
  getFileContentType: jest.fn(),
  getFileExists: jest.fn(),
  getFileStream: jest.fn(),
  getSignedUrl: jest.fn(),
  isConfigured: jest.fn(),
  listFileKeysByPrefix: jest.fn(),
  uploadStreamMultipart: jest.fn(),
};

const bunnyStreamServiceMock = {
  getMediaConfigurationSignature: jest.fn(),
  getUrl: jest.fn(),
  isConfigured: jest.fn(),
};

type SignedInActor = { user: UserWithCredentials; cookie: string; http: TenantHttpClient };

describe("Course duplication (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let runAsTenant: RunAsTenant;
  let source: SharingTenant;
  let otherTenant: SharingTenant;
  let baseUrl: string;
  let admin: UserWithCredentials;
  let adminHttp: TenantHttpClient;
  let openSockets: CourseChatSocket[] = [];

  beforeAll(async () => {
    const e2e = await createE2ETest({
      useDbProxy: true,
      customProviders: [
        { provide: S3Service, useValue: s3ServiceMock },
        { provide: BunnyStreamService, useValue: bunnyStreamServiceMock },
        {
          provide: "CACHE_MANAGER",
          useValue: { get: jest.fn().mockResolvedValue(""), set: jest.fn() },
        },
      ],
    });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    runAsTenant = e2e.runAsTenant;
    ({ source, target: otherTenant } = await prepareSharingTenants(dbAdmin, e2e.defaultTenantId));
    baseUrl = await listenOnLoopback(app);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await truncateTables(dbAdmin, COURSE_DUPLICATION_TABLES);
    restoreProviderDoubles();

    await createGlobalSettingsForTenants(db, runAsTenant, [source, otherTenant]);
    ({ admin, http: adminHttp } = await signInAsTenantAdmin({
      app,
      db,
      runAsTenant,
      tenant: source,
    }));
  });

  afterEach(async () => {
    openSockets.forEach(({ socket }) => socket.disconnect());
    openSockets = [];
    await truncateTables(dbAdmin, COURSE_DUPLICATION_TABLES);
  });

  const restoreProviderDoubles = () => {
    Object.values(s3ServiceMock).forEach((mock) => mock.mockReset());
    Object.values(bunnyStreamServiceMock).forEach((mock) => mock.mockReset());

    s3ServiceMock.isConfigured.mockReturnValue(true);
    s3ServiceMock.getFileExists.mockResolvedValue(true);
    s3ServiceMock.getFileStream.mockImplementation(async () => ({
      stream: Readable.from(Buffer.from("bytes")),
      contentType: "application/octet-stream",
    }));
    s3ServiceMock.getSignedUrl.mockImplementation(
      async (key: string) => `https://storage.example.com/${key}`,
    );
    s3ServiceMock.listFileKeysByPrefix.mockResolvedValue([]);
    bunnyStreamServiceMock.isConfigured.mockResolvedValue(false);
    bunnyStreamServiceMock.getMediaConfigurationSignature.mockResolvedValue("");
  };

  const createTenantUser = (actor: DuplicatingActor) =>
    runAsTenant(source.id, () => {
      const userFactory = createUserFactory(db).withCredentials({
        password: SHARING_ADMIN_PASSWORD,
      });

      return match(actor)
        .with(DUPLICATING_ACTORS.ADMIN, () => userFactory.withAdminSettings(db))
        .with(DUPLICATING_ACTORS.CONTENT_CREATOR, () => userFactory.withContentCreatorSettings(db))
        .with(DUPLICATING_ACTORS.STUDENT, () => userFactory.withUserSettings(db))
        .exhaustive()
        .create({ tenantId: source.id });
    });

  const signInAs = async (actor: DuplicatingActor): Promise<SignedInActor> => {
    const user = await createTenantUser(actor);
    const cookie = await cookieFor(user, app, source.host);

    return { user, cookie, http: createTenantHttpClient(app, source, [cookie]) };
  };

  const createCourseAuthoredBy = (authorId: UUIDType) =>
    createSourceCourse({ db, runAsTenant, tenant: source, authorId });

  const findAuthorId = (author: SourceCourseAuthor, actor: SignedInActor) =>
    match(author)
      .with(SOURCE_COURSE_AUTHORS.ACTOR, () => actor.user.id)
      .with(SOURCE_COURSE_AUTHORS.OTHER_USER, () => admin.id)
      .exhaustive();

  const readTenantCourseIds = async (tenantId: UUIDType) =>
    (
      await dbAdmin.select({ id: courses.id }).from(courses).where(eq(courses.tenantId, tenantId))
    ).map(({ id }) => id);

  const readCourse = async (courseId: UUIDType) => {
    const [course] = await dbAdmin
      .select({
        authorId: courses.authorId,
        title: courses.title,
        availableLocales: courses.availableLocales,
      })
      .from(courses)
      .where(eq(courses.id, courseId));

    return course;
  };

  const arrangeLearnerRecord = (learnerRecord: LearnerRecord, sourceCourse: SourceCourse) =>
    runAsTenant(source.id, async () => {
      const student = await createUserFactory(db).withUserSettings(db).create({
        tenantId: source.id,
      });

      await match(learnerRecord)
        .with(LEARNER_RECORDS.ENROLLMENT, () =>
          createStudentCourseFactory(db).create({
            studentId: student.id,
            courseId: sourceCourse.courseId,
          }),
        )
        .with(LEARNER_RECORDS.LESSON_PROGRESS, () =>
          createStudentLessonProgressFactory(db).create({
            studentId: student.id,
            chapterId: sourceCourse.chapterId,
            lessonId: sourceCourse.lessonId,
          }),
        )
        .with(LEARNER_RECORDS.CERTIFICATE, () =>
          createCertificateFactory(db).create({
            userId: student.id,
            courseId: sourceCourse.courseId,
          }),
        )
        .with(LEARNER_RECORDS.LEARNING_PATH_MEMBERSHIP, async () => {
          const learningPath = await createLearningPathFactory(db).create({ authorId: admin.id });

          return createLearningPathCourseFactory(db).create({
            learningPathId: learningPath.id,
            courseId: sourceCourse.courseId,
          });
        })
        .exhaustive();
    });

  const countLearnerRecords = async (learnerRecord: LearnerRecord, courseId: UUIDType) => {
    const records = await match(learnerRecord)
      .with(LEARNER_RECORDS.ENROLLMENT, () =>
        dbAdmin
          .select({ id: studentCourses.id })
          .from(studentCourses)
          .where(eq(studentCourses.courseId, courseId)),
      )
      .with(LEARNER_RECORDS.LESSON_PROGRESS, () =>
        dbAdmin
          .select({ id: studentLessonProgress.id })
          .from(studentLessonProgress)
          .innerJoin(chapters, eq(chapters.id, studentLessonProgress.chapterId))
          .where(eq(chapters.courseId, courseId)),
      )
      .with(LEARNER_RECORDS.CERTIFICATE, () =>
        dbAdmin
          .select({ id: certificates.id })
          .from(certificates)
          .where(eq(certificates.courseId, courseId)),
      )
      .with(LEARNER_RECORDS.LEARNING_PATH_MEMBERSHIP, () =>
        dbAdmin
          .select({ id: learningPathCourses.id })
          .from(learningPathCourses)
          .where(eq(learningPathCourses.courseId, courseId)),
      )
      .exhaustive();

    return records.length;
  };

  const placeForeignLessonVideo = ({ lessonId }: SourceCourse) =>
    runAsTenant(source.id, () =>
      db
        .update(lessons)
        .set({ fileS3Key: `${otherTenant.id}/lesson/${randomUUID()}.mp4`, fileType: "mp4" })
        .where(eq(lessons.id, lessonId)),
    );

  const connectSocket = async ({ user, cookie }: SignedInActor) => {
    const socket = await connectCourseChatSocket(app, baseUrl, {
      user,
      cookie,
      tenantReferer: `${source.host}/`,
    });
    openSockets.push(socket);

    return socket;
  };

  const buildStatusChange = (
    duplication: { courseId: UUIDType; jobId: string },
    sourceCourseId: UUIDType,
    status: CourseDuplicationStatus,
  ) => ({
    courseId: duplication.courseId,
    sourceCourseId,
    jobId: duplication.jobId,
    status,
    messageKey: match(status)
      .with(
        COURSE_DUPLICATION_STATUS.PROCESSING,
        () => COURSE_DUPLICATION_SOCKET.MESSAGE_KEYS.PROCESSING,
      )
      .with(
        COURSE_DUPLICATION_STATUS.COMPLETED,
        () => COURSE_DUPLICATION_SOCKET.MESSAGE_KEYS.COMPLETED,
      )
      .with(COURSE_DUPLICATION_STATUS.FAILED, () => COURSE_DUPLICATION_SOCKET.MESSAGE_KEYS.FAILED)
      .exhaustive(),
  });

  const waitForStatusChange = (socket: CourseChatSocket, status: CourseDuplicationStatus) =>
    waitForSocketEvent(
      socket,
      COURSE_DUPLICATION_SOCKET.EVENTS.STATUS_CHANGED,
      (payload) => (payload as { status?: unknown }).status === status,
    );

  const findCourseDuplicatedEvents = (courseId: UUIDType) =>
    dbAdmin
      .select({ status: outboxEvents.status, payload: outboxEvents.payload })
      .from(outboxEvents)
      .where(
        and(
          eq(outboxEvents.eventType, CourseDuplicatedEvent.name),
          eq(outboxEvents.tenantId, source.id),
        ),
      )
      .then((events) =>
        events.filter(
          ({ payload }) =>
            (payload.courseDuplicatedData as { courseId?: unknown } | undefined)?.courseId ===
            courseId,
        ),
      );

  describe("access", () => {
    it.each(ALLOWED_DUPLICATION_CASES)(
      "lets $actor duplicate $author course and makes them the copy's author",
      async ({ actor, author }) => {
        const signedInActor = await signInAs(actor);
        const sourceCourse = await createCourseAuthoredBy(findAuthorId(author, signedInActor));

        const { courseId, job } = await duplicateCourseAndWait(
          signedInActor.http,
          sourceCourse.courseId,
        );

        expect({ job, authorId: (await readCourse(courseId)).authorId }).toMatchObject({
          job: { state: "completed", failedReason: null },
          authorId: signedInActor.user.id,
        });
      },
    );

    it.each(REFUSED_DUPLICATION_CASES)(
      "refuses $actor duplicating $author course without creating a copy",
      async ({ actor, author, message }) => {
        const signedInActor = await signInAs(actor);
        const sourceCourse = await createCourseAuthoredBy(findAuthorId(author, signedInActor));

        const response = await signedInActor.http
          .post(`/api/course/${sourceCourse.courseId}/duplicate`)
          .expect(403);

        expect(response.body).toMatchObject({ message });
        expect(await readTenantCourseIds(source.id)).toEqual([sourceCourse.courseId]);
      },
    );

    it("does not find a course of another tenant", async () => {
      const { admin: otherTenantAdmin } = await signInAsTenantAdmin({
        app,
        db,
        runAsTenant,
        tenant: otherTenant,
      });
      const otherTenantCourse = await createSourceCourse({
        db,
        runAsTenant,
        tenant: otherTenant,
        authorId: otherTenantAdmin.id,
      });

      const response = await adminHttp
        .post(`/api/course/${otherTenantCourse.courseId}/duplicate`)
        .expect(404);

      expect(response.body).toMatchObject({
        message: "courseDuplication.error.sourceCourseNotFound",
      });
      expect(await readTenantCourseIds(source.id)).toEqual([]);
    });
  });

  describe("the copy", () => {
    it("adds the copy suffix of each language to the translated titles", async () => {
      const sourceCourse = await createCourseAuthoredBy(admin.id);
      await runAsTenant(source.id, () =>
        db
          .update(courses)
          .set({
            title: TRANSLATED_SOURCE_COURSE.title,
            availableLocales: TRANSLATED_SOURCE_COURSE.availableLocales,
          })
          .where(eq(courses.id, sourceCourse.courseId)),
      );

      const { courseId, job } = await duplicateCourseAndWait(adminHttp, sourceCourse.courseId);

      expect(job).toMatchObject({ state: "completed", failedReason: null });
      expect(await readCourse(courseId)).toMatchObject({
        title: TRANSLATED_SOURCE_COURSE.expectedCopyTitle,
        availableLocales: TRANSLATED_SOURCE_COURSE.availableLocales,
      });
    });

    it.each(LEARNER_RECORD_CASES)(
      "leaves the source's $learnerRecord behind",
      async ({ learnerRecord }) => {
        const sourceCourse = await createCourseAuthoredBy(admin.id);
        await arrangeLearnerRecord(learnerRecord, sourceCourse);

        const { courseId, job } = await duplicateCourseAndWait(adminHttp, sourceCourse.courseId);

        expect(job).toMatchObject({ state: "completed", failedReason: null });
        expect({
          source: await countLearnerRecords(learnerRecord, sourceCourse.courseId),
          copy: await countLearnerRecords(learnerRecord, courseId),
        }).toEqual({ source: 1, copy: 0 });
      },
    );
  });

  describe("status updates", () => {
    it("tells the duplicating user that the copy is processing and then completed", async () => {
      const signedInAdmin = await signInAs(DUPLICATING_ACTORS.ADMIN);
      const socket = await connectSocket(signedInAdmin);
      const sourceCourse = await createCourseAuthoredBy(signedInAdmin.user.id);

      const duplication = await requestCourseDuplication(signedInAdmin.http, sourceCourse.courseId);
      await waitForStatusChange(socket, COURSE_DUPLICATION_STATUS.COMPLETED);
      await waitForCourseDuplicationJob(signedInAdmin.http, duplication.jobId);

      expect(receivedEventsNamed(socket, COURSE_DUPLICATION_SOCKET.EVENTS.STATUS_CHANGED)).toEqual([
        buildStatusChange(duplication, sourceCourse.courseId, COURSE_DUPLICATION_STATUS.PROCESSING),
        buildStatusChange(duplication, sourceCourse.courseId, COURSE_DUPLICATION_STATUS.COMPLETED),
      ]);
    });

    it("tells the duplicating user that the copy failed and keeps the placeholder", async () => {
      const signedInAdmin = await signInAs(DUPLICATING_ACTORS.ADMIN);
      const socket = await connectSocket(signedInAdmin);
      const sourceCourse = await createCourseAuthoredBy(signedInAdmin.user.id);
      await placeForeignLessonVideo(sourceCourse);

      const duplication = await requestCourseDuplication(signedInAdmin.http, sourceCourse.courseId);
      await waitForStatusChange(socket, COURSE_DUPLICATION_STATUS.FAILED);
      await waitForCourseDuplicationJob(signedInAdmin.http, duplication.jobId);

      expect(receivedEventsNamed(socket, COURSE_DUPLICATION_SOCKET.EVENTS.STATUS_CHANGED)).toEqual([
        buildStatusChange(duplication, sourceCourse.courseId, COURSE_DUPLICATION_STATUS.PROCESSING),
        buildStatusChange(duplication, sourceCourse.courseId, COURSE_DUPLICATION_STATUS.FAILED),
      ]);
      expect(await readTenantCourseIds(source.id)).toEqual(
        expect.arrayContaining([sourceCourse.courseId, duplication.courseId]),
      );
    });
  });

  describe("job status", () => {
    it("reports a failed copy with its reason", async () => {
      const sourceCourse = await createCourseAuthoredBy(admin.id);
      await placeForeignLessonVideo(sourceCourse);

      const { job } = await duplicateCourseAndWait(adminHttp, sourceCourse.courseId);

      expect(job).toMatchObject({
        state: "failed",
        failedReason: "courseDuplication.error.foreignSourceAsset",
      });
    });

    it("does not find an unknown job", async () => {
      const response = await adminHttp
        .get(`/api/course/duplication-jobs/${randomUUID()}`)
        .expect(404);

      expect(response.body).toMatchObject({ message: "courseDuplication.error.jobNotFound" });
    });
  });

  describe("course duplicated event", () => {
    it("records the duplication once the copy completes", async () => {
      const sourceCourse = await createCourseAuthoredBy(admin.id);

      const { courseId } = await duplicateCourseAndWait(adminHttp, sourceCourse.courseId);

      expect(await findCourseDuplicatedEvents(courseId)).toEqual([
        {
          status: OUTBOX_STATUSES.PENDING,
          payload: {
            courseDuplicatedData: {
              tenantId: source.id,
              sourceCourseId: sourceCourse.courseId,
              courseId,
              actorId: admin.id,
              duplicatedAt: expect.any(String),
            },
          },
        },
      ]);
    });

    it("records nothing when the copy fails", async () => {
      const sourceCourse = await createCourseAuthoredBy(admin.id);
      await placeForeignLessonVideo(sourceCourse);

      const { courseId } = await duplicateCourseAndWait(adminHttp, sourceCourse.courseId);

      expect(await findCourseDuplicatedEvents(courseId)).toEqual([]);
    });
  });
});
