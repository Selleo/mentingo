import { OnboardingPages, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";

import { UpdateUserEvent } from "src/events";
import { userOnboarding, users } from "src/storage/schema";

import {
  arrangeSignedInUserWithRole,
  arrangeUserWithRole,
  createUserManagementTestContext,
  findOutboxPayloads,
  resetUserManagementTenant,
  type UserManagementTestContext,
} from "../../../test/helpers/user-management";

import {
  ALL_ONBOARDING_PAGES_PENDING,
  LAST_ADMIN_CHANGE_CASES,
  ONBOARDING_PAGE_CASES,
  PUBLIC_PROFILE_DETAILS,
  UPDATED_JOB_TITLE,
} from "./user-account.scenarios";

import type { SignedInUser } from "../../../test/helpers/tenant-user-limit";

describe("User account (e2e)", () => {
  let context: UserManagementTestContext;
  let admin: SignedInUser;

  const markOnboardingPage = (cookie: string, page: OnboardingPages) =>
    request(context.app.getHttpServer())
      .patch(`/api/user/onboarding-status/${page}`)
      .set("Cookie", cookie)
      .expect(200);

  const updateUserAsAdmin = (userId: string, body: Record<string, unknown>) =>
    request(context.app.getHttpServer())
      .patch("/api/user/admin")
      .query({ id: userId })
      .set("Cookie", admin.cookie)
      .send(body);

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

  describe("onboarding", () => {
    it.each(ONBOARDING_PAGE_CASES)("marks only the $page page as completed", async ({ page }) => {
      const student = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);

      const response = await markOnboardingPage(student.cookie, page);

      expect(response.body.data).toMatchObject({
        ...ALL_ONBOARDING_PAGES_PENDING,
        [page]: true,
      });
    });

    it("keeps pages completed earlier", async () => {
      const student = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);
      await markOnboardingPage(student.cookie, OnboardingPages.DASHBOARD);

      const response = await markOnboardingPage(student.cookie, OnboardingPages.PROFILE);

      expect(response.body.data).toMatchObject({
        ...ALL_ONBOARDING_PAGES_PENDING,
        [OnboardingPages.DASHBOARD]: true,
        [OnboardingPages.PROFILE]: true,
      });
    });

    it("starts tracking onboarding for a user who has no progress yet", async () => {
      const student = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);
      await context.dbAdmin
        .delete(userOnboarding)
        .where(eq(userOnboarding.userId, student.user.id));

      const response = await markOnboardingPage(student.cookie, OnboardingPages.COURSES);

      expect(response.body.data).toMatchObject({
        ...ALL_ONBOARDING_PAGES_PENDING,
        userId: student.user.id,
        [OnboardingPages.COURSES]: true,
      });
    });

    it("resets every page so the onboarding shows again", async () => {
      const student = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);
      await markOnboardingPage(student.cookie, OnboardingPages.DASHBOARD);
      await markOnboardingPage(student.cookie, OnboardingPages.SETTINGS);

      const response = await request(context.app.getHttpServer())
        .patch("/api/user/onboarding-status/reset")
        .set("Cookie", student.cookie)
        .expect(200);

      expect(response.body.data).toMatchObject(ALL_ONBOARDING_PAGES_PENDING);
    });

    it("reports onboarding progress with the current user", async () => {
      const student = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);
      await markOnboardingPage(student.cookie, OnboardingPages.ANNOUNCEMENTS);

      const response = await request(context.app.getHttpServer())
        .get("/api/auth/current-user")
        .set("Cookie", student.cookie)
        .expect(200);

      expect(response.body.data.onboardingStatus).toMatchObject({
        ...ALL_ONBOARDING_PAGES_PENDING,
        [OnboardingPages.ANNOUNCEMENTS]: true,
      });
    });
  });

  describe("PATCH /api/user/details", () => {
    const upsertDetails = (cookie: string, body: Record<string, unknown>) =>
      request(context.app.getHttpServer())
        .patch("/api/user/details")
        .set("Cookie", cookie)
        .send(body)
        .expect(200);

    const getDetails = (userId: string) =>
      request(context.app.getHttpServer())
        .get("/api/user/details")
        .query({ userId })
        .set("Cookie", admin.cookie)
        .expect(200);

    it("creates the public profile details of a user who has none", async () => {
      const author = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

      const response = await upsertDetails(author.cookie, PUBLIC_PROFILE_DETAILS);
      const details = await getDetails(author.user.id);

      expect(response.body.data).toEqual({
        id: author.user.id,
        message: "User details updated successfully",
      });
      expect(details.body.data).toMatchObject({
        id: author.user.id,
        description: PUBLIC_PROFILE_DETAILS.description,
        contactEmail: PUBLIC_PROFILE_DETAILS.contactEmail,
        contactPhone: PUBLIC_PROFILE_DETAILS.contactPhoneNumber,
        jobTitle: PUBLIC_PROFILE_DETAILS.jobTitle,
      });
    });

    it("changes only the given details of an existing profile", async () => {
      const author = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
      await upsertDetails(author.cookie, PUBLIC_PROFILE_DETAILS);

      await upsertDetails(author.cookie, { jobTitle: UPDATED_JOB_TITLE });
      const details = await getDetails(author.user.id);

      expect(details.body.data).toMatchObject({
        description: PUBLIC_PROFILE_DETAILS.description,
        contactEmail: PUBLIC_PROFILE_DETAILS.contactEmail,
        jobTitle: UPDATED_JOB_TITLE,
      });
    });
  });

  describe("PATCH /api/user/admin", () => {
    it.each(LAST_ADMIN_CHANGE_CASES)(
      "refuses a change that $change the only active admin",
      async ({ body }) => {
        const response = await updateUserAsAdmin(admin.user.id, body);

        const [storedAdmin] = await context.dbAdmin
          .select({ archived: users.archived })
          .from(users)
          .where(eq(users.id, admin.user.id));
        const adminAfterChange = await request(context.app.getHttpServer())
          .get("/api/user")
          .query({ id: admin.user.id })
          .set("Cookie", admin.cookie)
          .expect(200);

        expect(response).toMatchObject({
          status: 400,
          body: { message: "adminUsersView.toast.lastActiveAdminRequired" },
        });
        expect(storedAdmin).toEqual({ archived: false });
        expect(adminAfterChange.body.data.roleSlugs).toEqual([SYSTEM_ROLE_SLUGS.ADMIN]);
      },
    );

    it("lets an admin change another user's profile, email and archive state", async () => {
      const student = await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);
      const changes = {
        firstName: "Renamed",
        lastName: "Learner",
        email: "renamed.learner@account.test",
        archived: true,
      };

      const response = await updateUserAsAdmin(student.id, changes).expect(200);

      expect(response.body.data).toMatchObject({ id: student.id, ...changes });
    });

    it("records a change of a user's data with its previous and new state", async () => {
      const student = await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);

      await updateUserAsAdmin(student.id, { firstName: "Renamed" }).expect(200);

      expect(await findOutboxPayloads<UpdateUserEvent>(context, UpdateUserEvent)).toEqual([
        {
          userUpdateData: expect.objectContaining({
            userId: student.id,
            actor: expect.objectContaining({ userId: admin.user.id }),
            previousUserData: expect.objectContaining({ firstName: student.firstName }),
            updatedUserData: expect.objectContaining({ firstName: "Renamed" }),
          }),
        },
      ]);
    });

    it("records nothing when the submitted roles match the user's roles", async () => {
      const student = await arrangeUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);

      await updateUserAsAdmin(student.id, { roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT] }).expect(200);

      expect(await findOutboxPayloads(context, UpdateUserEvent)).toEqual([]);
    });
  });
});
