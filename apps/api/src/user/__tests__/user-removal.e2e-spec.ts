import { SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { ArchiveUsersEvent, DeleteUserEvent } from "src/events";
import { coursesSummaryStats, userExternalIdentities, users } from "src/storage/schema";

import { createCourseSummaryStatsFactory } from "../../../test/factory/course-summary-stats.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import {
  createDirectorySyncConnectionFactory,
  createUserExternalIdentityFactory,
} from "../../../test/factory/directory-sync.factory";
import { createStudentCourseFactory } from "../../../test/factory/student-course.factory";
import {
  arrangeSignedInUserWithRole,
  arrangeUserWithRole,
  createUserManagementTestContext,
  findOutboxPayloads,
  resetUserManagementTenant,
  type UserManagementTestContext,
} from "../../../test/helpers/user-management";

import {
  DELETED_USER_PROFILE,
  DELETION_REFUSAL_CASES,
  DELETION_REFUSED_TARGETS,
  ENROLLMENT_COMPLETED_AT,
  ENROLLMENT_KINDS,
  ENROLLMENT_PAYMENT_ID,
  STATISTICS_BEFORE_DELETION,
  STATISTICS_DEFLATION_CASES,
  USER_DELETED_AT,
} from "./user-removal.scenarios";

import type { UserWithCredentials } from "../../../test/factory/user.factory";
import type { SignedInUser } from "../../../test/helpers/tenant-user-limit";

type DeletionRefusedTarget =
  (typeof DELETION_REFUSED_TARGETS)[keyof typeof DELETION_REFUSED_TARGETS];
type EnrollmentKind = (typeof ENROLLMENT_KINDS)[keyof typeof ENROLLMENT_KINDS];

describe("User removal (e2e)", () => {
  let context: UserManagementTestContext;
  let admin: SignedInUser;

  const archiveUsers = (userIds: string[], cookie = admin.cookie) =>
    request(context.app.getHttpServer())
      .patch("/api/user/bulk/archive")
      .set("Cookie", cookie)
      .send({ userIds });

  const deleteUsers = (userIds: string[], cookie = admin.cookie) =>
    request(context.app.getHttpServer())
      .delete("/api/user")
      .set("Cookie", cookie)
      .send({ userIds });

  const findUsers = (userIds: string[]) =>
    context.dbAdmin
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        archived: users.archived,
        deletedAt: users.deletedAt,
      })
      .from(users)
      .where(inArray(users.id, userIds))
      .orderBy(users.email);

  const arrangeStudent = (overrides: Partial<UserWithCredentials> = {}) =>
    arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT, overrides);

  const arrangeRefusedDeletionTarget = (target: DeletionRefusedTarget) =>
    match(target)
      .with(DELETION_REFUSED_TARGETS.THE_ACTING_ADMIN, async () => admin.user)
      .with(DELETION_REFUSED_TARGETS.ANOTHER_ADMIN, () =>
        arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.ADMIN),
      )
      .with(DELETION_REFUSED_TARGETS.A_CONTENT_CREATOR, () =>
        arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.CONTENT_CREATOR),
      )
      .exhaustive();

  const enrollmentAttributes = (enrollment: EnrollmentKind) =>
    match(enrollment)
      .with(ENROLLMENT_KINDS.COMPLETED_FREE, () => ({ completedAt: ENROLLMENT_COMPLETED_AT }))
      .with(ENROLLMENT_KINDS.IN_PROGRESS_FREE, () => ({}))
      .with(ENROLLMENT_KINDS.IN_PROGRESS_PAID, () => ({ paymentId: ENROLLMENT_PAYMENT_ID }))
      .exhaustive();

  const arrangeEnrolledStudent = async (enrollment: EnrollmentKind) => {
    const student = await arrangeStudent();
    const course = await context.runAsTenant(context.tenantId, async () => {
      const createdCourse = await createCourseFactory(context.db).create({
        authorId: admin.user.id,
      });
      await createCourseSummaryStatsFactory(context.db).create({
        courseId: createdCourse.id,
        authorId: admin.user.id,
        ...STATISTICS_BEFORE_DELETION,
      });
      await createStudentCourseFactory(context.db).create({
        studentId: student.id,
        courseId: createdCourse.id,
        ...enrollmentAttributes(enrollment),
      });

      return createdCourse;
    });

    return { student, course };
  };

  beforeAll(async () => {
    context = await createUserManagementTestContext();
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetUserManagementTenant(context);
    admin = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.ADMIN);
  });

  afterEach(async () => {
    await resetUserManagementTenant(context);
  });

  describe("PATCH /api/user/bulk/archive", () => {
    it("archives the active users and counts the ones already archived", async () => {
      const activeStudents = [await arrangeStudent(), await arrangeStudent()];
      const archivedStudent = await arrangeStudent({ archived: true });
      const userIds = [...activeStudents, archivedStudent].map(({ id }) => id);

      const response = await archiveUsers(userIds).expect(200);

      expect(response.body.data).toEqual({ archivedUsersCount: 2, usersAlreadyArchivedCount: 1 });
      expect(await findUsers(userIds)).toEqual(
        expect.arrayContaining(
          userIds.map((id) => expect.objectContaining({ id, archived: true, deletedAt: null })),
        ),
      );
    });

    it("announces only the users it archived", async () => {
      const activeStudent = await arrangeStudent();
      const archivedStudent = await arrangeStudent({ archived: true });

      await archiveUsers([activeStudent.id, archivedStudent.id]).expect(200);

      expect(await findOutboxPayloads<ArchiveUsersEvent>(context, ArchiveUsersEvent)).toEqual([
        { userIds: [activeStudent.id] },
      ]);
    });

    it("reports not found when every selected user is already archived or deleted", async () => {
      const archivedStudent = await arrangeStudent({ archived: true });
      const deletedStudent = await arrangeStudent({ deletedAt: USER_DELETED_AT });

      await archiveUsers([archivedStudent.id, deletedStudent.id]).expect(404);

      expect(await findOutboxPayloads(context, ArchiveUsersEvent)).toEqual([]);
    });

    it("refuses to archive the only active admin and archives nobody", async () => {
      const student = await arrangeStudent();

      const response = await archiveUsers([admin.user.id, student.id]);

      expect(response).toMatchObject({
        status: 400,
        body: { message: "adminUsersView.toast.lastActiveAdminRequired" },
      });
      expect(await findUsers([admin.user.id, student.id])).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: admin.user.id, archived: false }),
          expect.objectContaining({ id: student.id, archived: false }),
        ]),
      );
    });

    it("stops attributing the archive to the directory once an admin archives the user", async () => {
      const student = await arrangeStudent();
      await context.runAsTenant(context.tenantId, async () => {
        const connection = await createDirectorySyncConnectionFactory(context.db).create({
          tenantId: context.tenantId,
          createdByUserId: admin.user.id,
        });
        await createUserExternalIdentityFactory(context.db).create({
          tenantId: context.tenantId,
          userId: student.id,
          connectionId: connection.id,
          archivedByDirectorySync: true,
        });
      });

      await archiveUsers([student.id]).expect(200);

      const [identity] = await context.dbAdmin
        .select({ archivedByDirectorySync: userExternalIdentities.archivedByDirectorySync })
        .from(userExternalIdentities)
        .where(eq(userExternalIdentities.userId, student.id));

      expect(identity).toEqual({ archivedByDirectorySync: false });
    });

    it("refuses users without the user management permission", async () => {
      const student = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);

      await archiveUsers([student.user.id], student.cookie).expect(403);
    });
  });

  describe("DELETE /api/user", () => {
    it("anonymizes and soft-deletes every selected student", async () => {
      const students = [await arrangeStudent(), await arrangeStudent()];
      const studentIds = students.map(({ id }) => id);

      await deleteUsers(studentIds).expect(200);

      expect(await findUsers(studentIds)).toEqual(
        expect.arrayContaining(
          students.map(({ id }) =>
            expect.objectContaining({
              id,
              email: `deleted_${id.split("-")[0]}${DELETED_USER_PROFILE.emailDomain}`,
              firstName: DELETED_USER_PROFILE.firstName,
              lastName: DELETED_USER_PROFILE.lastName,
              deletedAt: expect.any(String),
            }),
          ),
        ),
      );
    });

    it("announces each deletion with the student's data from before anonymization", async () => {
      const student = await arrangeStudent();

      await deleteUsers([student.id]).expect(200);

      expect(await findOutboxPayloads<DeleteUserEvent>(context, DeleteUserEvent)).toEqual([
        {
          deleteUserData: expect.objectContaining({
            userId: student.id,
            actor: expect.objectContaining({ userId: admin.user.id }),
            deletedUserData: expect.objectContaining({
              email: student.email,
              firstName: student.firstName,
              roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT],
            }),
          }),
        },
      ]);
    });

    it.each(DELETION_REFUSAL_CASES)(
      "deletes nobody when the selection includes $target",
      async ({ target }) => {
        const student = await arrangeStudent();
        const refusedUser = await arrangeRefusedDeletionTarget(target);

        await deleteUsers([student.id, refusedUser.id]).expect(400);

        expect(await findUsers([student.id, refusedUser.id])).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ id: student.id, deletedAt: null }),
            expect.objectContaining({ id: refusedUser.id, deletedAt: null }),
          ]),
        );
        expect(await findOutboxPayloads(context, DeleteUserEvent)).toEqual([]);
      },
    );

    it.each(STATISTICS_DEFLATION_CASES)(
      "takes a student with $enrollment out of the course statistics",
      async ({ enrollment, expectedStatistics }) => {
        const { student, course } = await arrangeEnrolledStudent(enrollment);

        await deleteUsers([student.id]).expect(200);

        const [statistics] = await context.dbAdmin
          .select({
            completedCourseStudentCount: coursesSummaryStats.completedCourseStudentCount,
            freePurchasedCount: coursesSummaryStats.freePurchasedCount,
            paidPurchasedCount: coursesSummaryStats.paidPurchasedCount,
          })
          .from(coursesSummaryStats)
          .where(eq(coursesSummaryStats.courseId, course.id));

        expect(statistics).toEqual(expectedStatistics);
      },
    );

    it("refuses users without the user management permission", async () => {
      const student = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);
      const otherStudent = await arrangeStudent();

      await deleteUsers([otherStudent.id], student.cookie).expect(403);
    });
  });
});
