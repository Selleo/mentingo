import { SYSTEM_ROLE_SLUGS, type SystemRoleSlug } from "@repo/shared";
import { eq, isNull, sql } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { courseChatMessages, settings } from "src/storage/schema";

import { createE2ETest } from "../create-e2e-test";
import { createCourseFactory } from "../factory/course.factory";
import { createStudentCourseFactory } from "../factory/student-course.factory";
import { createUserFactory, type UserWithCredentials } from "../factory/user.factory";

import { assignSystemRoleToUserInTests } from "./permission-role-helpers";
import { DEFAULT_TEST_TENANT_HOST } from "./tenant-helpers";
import { cookieFor, truncateAllTables } from "./test-helpers";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type {
  CourseChatMessageResponse,
  CreateCourseChatMessageBody,
} from "src/course-chat/schemas/course-chat.schema";

const COURSE_CHAT_MEMBER_PASSWORD = "Password123!";

export type CourseChatE2EContext = {
  app: INestApplication;
  db: DatabasePg;
  dbAdmin: DatabasePg;
  defaultTenantId: UUIDType;
  runAsTenant: <T>(tenantId: UUIDType, callback: () => Promise<T>) => Promise<T>;
};

export type CourseChatMember = { user: UserWithCredentials; cookie: string; tenantReferer: string };

export async function createCourseChatE2EContext(
  options: Parameters<typeof createE2ETest>[0] = {},
): Promise<CourseChatE2EContext> {
  const { app, defaultTenantId, runAsTenant } = await createE2ETest({
    useDbProxy: true,
    ...options,
  });

  return { app, db: app.get(DB), dbAdmin: app.get(DB_ADMIN), defaultTenantId, runAsTenant };
}

export async function truncateCourseChatTables(context: CourseChatE2EContext) {
  await context.runAsTenant(context.defaultTenantId, () =>
    truncateAllTables(context.dbAdmin, context.db),
  );
}

export async function arrangeCourseDiscussions(
  context: CourseChatE2EContext,
  enabled: boolean,
  tenantId: UUIDType = context.defaultTenantId,
) {
  await context.runAsTenant(tenantId, () =>
    context.db
      .update(settings)
      .set({
        settings: sql`${settings.settings} || ${JSON.stringify({
          courseDiscussionsEnabled: enabled,
        })}::text::jsonb`,
      })
      .where(isNull(settings.userId)),
  );
}

export async function arrangeCourseChatMember(
  context: CourseChatE2EContext,
  options: { roleSlug?: SystemRoleSlug; tenantId?: UUIDType; tenantHost?: string } = {},
): Promise<CourseChatMember> {
  const roleSlug = options.roleSlug ?? SYSTEM_ROLE_SLUGS.STUDENT;
  const tenantId = options.tenantId ?? context.defaultTenantId;

  const user = await context.runAsTenant(tenantId, async () => {
    const userFactory = createUserFactory(context.db).withCredentials({
      password: COURSE_CHAT_MEMBER_PASSWORD,
    });
    const userFactoryWithSettings = match(roleSlug)
      .with(SYSTEM_ROLE_SLUGS.ADMIN, () => userFactory.withAdminSettings(context.db))
      .otherwise(() => userFactory.withUserSettings(context.db));

    const createdUser = await userFactoryWithSettings.create({ roleSlug, tenantId });
    await assignSystemRoleToUserInTests(context.db, createdUser.id, tenantId, roleSlug);

    return createdUser;
  });

  const tenantHost = options.tenantHost ?? DEFAULT_TEST_TENANT_HOST;

  return {
    user,
    cookie: await cookieFor(user, context.app, tenantHost),
    tenantReferer: `${tenantHost}/`,
  };
}

/** Creates a course authored by the first member and enrolls every given member in it. */
export async function arrangeCourseChatCourse(
  context: CourseChatE2EContext,
  members: CourseChatMember[],
  tenantId: UUIDType = context.defaultTenantId,
) {
  return context.runAsTenant(tenantId, async () => {
    const course = await createCourseFactory(context.db).create({
      authorId: members[0]?.user.id ?? "",
    });

    for (const { user } of members) {
      await createStudentCourseFactory(context.db).create({
        courseId: course.id,
        studentId: user.id,
      });
    }

    return course;
  });
}

export async function postCourseChatMessage(
  context: CourseChatE2EContext,
  member: CourseChatMember,
  courseId: UUIDType,
  body: CreateCourseChatMessageBody,
): Promise<CourseChatMessageResponse> {
  const response = await request(context.app.getHttpServer())
    .post(`/api/course-chat/${courseId}/messages`)
    .set("Referer", member.tenantReferer)
    .set("Cookie", member.cookie)
    .send(body)
    .expect(201);

  return response.body.data;
}

export async function fetchCourseChatThreads(
  context: CourseChatE2EContext,
  member: CourseChatMember,
  courseId: UUIDType,
  query: Record<string, string | number> = {},
): Promise<CourseChatMessageResponse[]> {
  const response = await request(context.app.getHttpServer())
    .get(`/api/course-chat/${courseId}/messages`)
    .query(query)
    .set("Referer", member.tenantReferer)
    .set("Cookie", member.cookie)
    .expect(200);

  return response.body.data;
}

/** Backdates a message so ordering-dependent assertions do not rely on request timing. */
export async function arrangeMessageCreatedAt(
  context: CourseChatE2EContext,
  messageId: UUIDType,
  createdAt: Date,
) {
  await context.runAsTenant(context.defaultTenantId, () =>
    context.db
      .update(courseChatMessages)
      .set({ createdAt: createdAt.toISOString() })
      .where(eq(courseChatMessages.id, messageId)),
  );
}
