import { randomUUID } from "node:crypto";

import { LIVE_TRAINING_DELIVERY_TYPES, SUPPORTED_LANGUAGES } from "@repo/shared";
import { and, desc, eq, isNull } from "drizzle-orm";
import request from "supertest";

import { calendarEvents, liveTrainings, settings } from "src/storage/schema";
import { settingsToJSONBuildObject } from "src/utils/settings-to-json-build-object";

import { createChapterFactory } from "../factory/chapter.factory";
import { createCourseFactory } from "../factory/course.factory";
import { createStudentCourseFactory } from "../factory/student-course.factory";

import { DEFAULT_E2E_GLOBAL_SETTINGS } from "./e2e-settings";

import type { SignedInUser } from "./course-enrollment";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { CreateLiveTrainingBody } from "src/live-training/schemas/create-live-training.schema";

/** Live trainings start on five-minute steps; returns the step at least `minutesFromNow` ahead. */
export const getFutureScheduleStep = (minutesFromNow: number) => {
  const date = new Date();
  const minutesToNextStep = (5 - (date.getMinutes() % 5)) % 5;

  date.setMinutes(date.getMinutes() + minutesToNextStep + minutesFromNow, 0, 0);

  return date.toISOString();
};

export const LIVE_TRAINING_TEST_TIMEZONE = "Europe/Warsaw";

type RunInTenant = <T>(fn: () => Promise<T>) => Promise<T>;

type GlobalSettingsOverrides = Partial<typeof DEFAULT_E2E_GLOBAL_SETTINGS>;

export const buildLiveTrainingBody = (
  overrides: Partial<CreateLiveTrainingBody> = {},
): CreateLiveTrainingBody => ({
  language: SUPPORTED_LANGUAGES.EN,
  title: `Live training ${randomUUID()}`,
  startsAt: getFutureScheduleStep(60),
  endsAt: getFutureScheduleStep(120),
  timezone: LIVE_TRAINING_TEST_TIMEZONE,
  deliveryType: LIVE_TRAINING_DELIVERY_TYPES.OFFLINE,
  ...overrides,
});

/**
 * Drives live trainings through the HTTP API the way trainers and learners do, and seeds the
 * surrounding courses and enrollments through the tenant-scoped (RLS) connection.
 */
export const createLiveTrainingHelpers = ({
  app,
  db,
  runInTenant,
}: {
  app: INestApplication;
  db: DatabasePg;
  runInTenant: RunInTenant;
}) => {
  const sendAs = (actor: SignedInUser, pendingRequest: request.Test) =>
    pendingRequest.set("Cookie", actor.cookies);

  const enableLiveTraining = (overrides: GlobalSettingsOverrides = {}) =>
    runInTenant(() =>
      db
        .update(settings)
        .set({
          settings: settingsToJSONBuildObject({
            ...DEFAULT_E2E_GLOBAL_SETTINGS,
            calendarEnabled: true,
            liveTrainingEnabled: true,
            ...overrides,
          }),
        })
        .where(isNull(settings.userId)),
    );

  const arrangeCourse = (authorId: UUIDType) =>
    runInTenant(() => createCourseFactory(db).create({ authorId, status: "published" }));

  const arrangeEnrollment = (studentId: UUIDType, courseId: UUIDType) =>
    runInTenant(() => createStudentCourseFactory(db).create({ studentId, courseId }));

  const createLiveTraining = (actor: SignedInUser, body: object) =>
    sendAs(actor, request(app.getHttpServer()).post("/api/live-training")).send(body);

  const findLatestLiveTrainingId = (organizerId: UUIDType) =>
    runInTenant(async () => {
      const [liveTraining] = await db
        .select({ id: liveTrainings.id })
        .from(liveTrainings)
        .innerJoin(calendarEvents, eq(calendarEvents.id, liveTrainings.calendarEventId))
        .where(
          and(eq(calendarEvents.organizerUserId, organizerId), isNull(liveTrainings.deletedAt)),
        )
        .orderBy(desc(liveTrainings.createdAt))
        .limit(1);

      if (!liveTraining) throw new Error(`No live training organized by ${organizerId}`);

      return liveTraining.id;
    });

  /** Schedules a live training through the API and returns its id. */
  const arrangeLiveTraining = async (
    organizer: SignedInUser,
    overrides: Partial<CreateLiveTrainingBody> = {},
  ) => {
    await createLiveTraining(organizer, buildLiveTrainingBody(overrides)).expect(201);

    return findLatestLiveTrainingId(organizer.user.id);
  };

  const getLiveTraining = (actor: SignedInUser, liveTrainingId: UUIDType) =>
    sendAs(actor, request(app.getHttpServer()).get(`/api/live-training/${liveTrainingId}`)).query({
      language: SUPPORTED_LANGUAGES.EN,
    });

  const listLiveTrainings = (actor: SignedInUser, query: object = {}) =>
    sendAs(actor, request(app.getHttpServer()).get("/api/live-training")).query({
      language: SUPPORTED_LANGUAGES.EN,
      ...query,
    });

  const updateLiveTraining = (actor: SignedInUser, liveTrainingId: UUIDType, body: object) =>
    sendAs(actor, request(app.getHttpServer()).patch(`/api/live-training/${liveTrainingId}`)).send({
      language: SUPPORTED_LANGUAGES.EN,
      ...body,
    });

  const deleteLiveTraining = (actor: SignedInUser, liveTrainingId: UUIDType) =>
    sendAs(actor, request(app.getHttpServer()).delete(`/api/live-training/${liveTrainingId}`));

  const startSession = (actor: SignedInUser, liveTrainingId: UUIDType) =>
    sendAs(
      actor,
      request(app.getHttpServer()).post(`/api/live-training/${liveTrainingId}/sessions/start`),
    ).query({ language: SUPPORTED_LANGUAGES.EN });

  const joinCurrentSession = (actor: SignedInUser, liveTrainingId: UUIDType) =>
    sendAs(
      actor,
      request(app.getHttpServer()).post(
        `/api/live-training/${liveTrainingId}/sessions/current/join`,
      ),
    ).query({ language: SUPPORTED_LANGUAGES.EN });

  const endSession = (actor: SignedInUser, liveTrainingId: UUIDType, sessionId: UUIDType) =>
    sendAs(
      actor,
      request(app.getHttpServer()).post(
        `/api/live-training/${liveTrainingId}/sessions/${sessionId}/end`,
      ),
    ).query({ language: SUPPORTED_LANGUAGES.EN });

  const getSessions = (actor: SignedInUser, liveTrainingId: UUIDType) =>
    sendAs(
      actor,
      request(app.getHttpServer()).get(`/api/live-training/${liveTrainingId}/sessions`),
    ).query({ language: SUPPORTED_LANGUAGES.EN });

  const getSession = (actor: SignedInUser, liveTrainingId: UUIDType, sessionId: UUIDType) =>
    sendAs(
      actor,
      request(app.getHttpServer()).get(
        `/api/live-training/${liveTrainingId}/sessions/${sessionId}`,
      ),
    ).query({ language: SUPPORTED_LANGUAGES.EN });

  /** Adds a live lesson to a new course of the author, scheduling its live training through the lesson API. */
  const arrangeLiveLesson = async (
    author: SignedInUser,
    liveTraining: Partial<Omit<CreateLiveTrainingBody, "language" | "linkedCourseIds">> = {},
  ) => {
    const course = await arrangeCourse(author.user.id);
    const chapter = await runInTenant(() =>
      createChapterFactory(db).create({ courseId: course.id, authorId: author.user.id }),
    );
    const response = await sendAs(
      author,
      request(app.getHttpServer()).post("/api/lesson/beta-create-lesson/live"),
    )
      .send({
        title: `Live lesson ${randomUUID()}`,
        chapterId: chapter.id,
        language: SUPPORTED_LANGUAGES.EN,
        liveTraining: {
          title: `Live lesson training ${randomUUID()}`,
          startsAt: getFutureScheduleStep(60),
          endsAt: getFutureScheduleStep(120),
          timezone: LIVE_TRAINING_TEST_TIMEZONE,
          deliveryType: LIVE_TRAINING_DELIVERY_TYPES.OFFLINE,
          ...liveTraining,
        },
      })
      .expect(201);
    const lessonId: UUIDType = response.body.data.id;
    const liveTrainingId: UUIDType = response.body.data.liveTrainingId;

    return { courseId: course.id, lessonId, liveTrainingId };
  };

  /** Starts a session through the API and returns its id. */
  const arrangeStartedSession = async (actor: SignedInUser, liveTrainingId: UUIDType) => {
    const response = await startSession(actor, liveTrainingId).expect(201);
    const sessionId: UUIDType = response.body.data.id;

    return sessionId;
  };

  return {
    sendAs,
    enableLiveTraining,
    arrangeCourse,
    arrangeEnrollment,
    arrangeLiveTraining,
    arrangeLiveLesson,
    arrangeStartedSession,
    createLiveTraining,
    findLatestLiveTrainingId,
    getLiveTraining,
    listLiveTrainings,
    updateLiveTraining,
    deleteLiveTraining,
    startSession,
    joinCurrentSession,
    endSession,
    getSessions,
    getSession,
  };
};

export type LiveTrainingHelpers = ReturnType<typeof createLiveTrainingHelpers>;
