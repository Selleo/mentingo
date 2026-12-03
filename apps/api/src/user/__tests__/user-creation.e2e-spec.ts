import { faker } from "@faker-js/faker";
import { AUTOMATION_EVENT_KINDS, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";

import { NotificationEvent } from "src/automation-execution/events/notification-event";
import { EmailAdapter } from "src/common/emails/adapters/email.adapter";
import { CreateUserEvent } from "src/events";
import { settings, userDetails, userOnboarding, users } from "src/storage/schema";

import { createGroupFactory } from "../../../test/factory/group.factory";
import { deliverPendingAutomationEmails } from "../../../test/helpers/automation-emails";
import {
  arrangeSignedInUserWithRole,
  createUserManagementTestContext,
  findOutboxPayloads,
  resetUserManagementTenant,
  updateUserSetting,
  type UserManagementTestContext,
} from "../../../test/helpers/user-management";

import {
  CREATED_USER_LANGUAGE_CASES,
  CREATED_USER_ROLE_CASES,
  CREATING_ADMIN_NAME,
} from "./user-creation.scenarios";

import type { SignedInUser } from "../../../test/helpers/tenant-user-limit";
import type { EmailTestingAdapter } from "../../../test/helpers/test-email.adapter";

describe("User creation (e2e)", () => {
  let context: UserManagementTestContext;
  let admin: SignedInUser;
  let emailAdapter: EmailTestingAdapter;

  const newUserDetails = () => ({
    email: faker.internet.email().toLowerCase(),
    firstName: faker.person.firstName(),
    lastName: faker.person.lastName(),
  });

  const createUser = (body: Record<string, unknown>, cookie = admin.cookie) =>
    request(context.app.getHttpServer()).post("/api/user").set("Cookie", cookie).send(body);

  const getUser = (userId: string) =>
    request(context.app.getHttpServer())
      .get("/api/user")
      .query({ id: userId })
      .set("Cookie", admin.cookie)
      .expect(200);

  const findUsersByEmail = (email: string) =>
    context.dbAdmin.select({ id: users.id }).from(users).where(eq(users.email, email));

  beforeAll(async () => {
    context = await createUserManagementTestContext({ manualAutomationEmails: true });
    emailAdapter = context.app.get(EmailAdapter) as EmailTestingAdapter;
  });

  afterAll(async () => {
    await context.app.close();
  });

  beforeEach(async () => {
    await resetUserManagementTenant(context);
    emailAdapter.clearEmails();
    admin = await arrangeSignedInUserWithRole(
      context,
      SYSTEM_ROLE_SLUGS.ADMIN,
      CREATING_ADMIN_NAME,
    );
  });

  afterEach(async () => {
    await resetUserManagementTenant(context);
  });

  describe("POST /api/user", () => {
    it.each(CREATED_USER_ROLE_CASES)(
      "creates a $roleSlug with fresh onboarding and a public contact email only for profile owners",
      async ({ roleSlug, getsPublicContactEmail }) => {
        const details = newUserDetails();

        const response = await createUser({ ...details, roleSlugs: [roleSlug] }).expect(201);
        const userId = response.body.data.id;

        const createdUser = await getUser(userId);
        const [onboarding] = await context.dbAdmin
          .select()
          .from(userOnboarding)
          .where(eq(userOnboarding.userId, userId));
        const contactDetails = await context.dbAdmin
          .select({ contactEmail: userDetails.contactEmail })
          .from(userDetails)
          .where(eq(userDetails.userId, userId));

        expect(createdUser.body.data).toMatchObject({
          ...details,
          roleSlugs: [roleSlug],
          archived: false,
          groups: [],
          managedGroups: [],
        });
        expect(onboarding).toMatchObject({
          dashboard: false,
          courses: false,
          announcements: false,
          profile: false,
          settings: false,
          providerInformation: false,
        });
        expect(contactDetails).toEqual(
          getsPublicContactEmail ? [{ contactEmail: details.email }] : [],
        );
      },
    );

    it.each(CREATED_USER_LANGUAGE_CASES)(
      "gives the new user $description",
      async ({ requestedLanguage, creatorLanguage, expectedLanguage }) => {
        await updateUserSetting(context, admin.user.id, "language", creatorLanguage);

        const response = await createUser({
          ...newUserDetails(),
          roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT],
          ...(requestedLanguage && { language: requestedLanguage }),
        }).expect(201);

        const [userSettings] = await context.dbAdmin
          .select({ settings: settings.settings })
          .from(settings)
          .where(eq(settings.userId, response.body.data.id));

        expect(userSettings.settings).toMatchObject({ language: expectedLanguage });
      },
    );

    it("records who created the user and invites them to set a password", async () => {
      const details = newUserDetails();

      const response = await createUser({
        ...details,
        roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT],
      }).expect(201);

      const creationEvents = await findOutboxPayloads<CreateUserEvent>(context, CreateUserEvent);
      const notificationEvents = await findOutboxPayloads<NotificationEvent>(
        context,
        NotificationEvent,
      );
      const invitedByUserName = `${CREATING_ADMIN_NAME.firstName} ${CREATING_ADMIN_NAME.lastName}`;

      expect(creationEvents).toEqual([
        {
          userCreationData: expect.objectContaining({
            userId: response.body.data.id,
            actor: expect.objectContaining({ userId: admin.user.id }),
            createdUserData: expect.objectContaining({
              email: details.email,
              roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT],
            }),
          }),
        },
      ]);
      expect(notificationEvents).toEqual([
        {
          notificationData: expect.objectContaining({
            kind: AUTOMATION_EVENT_KINDS.USER_INVITE,
            recipients: [
              expect.objectContaining({
                itemId: response.body.data.id,
                email: details.email,
                accountActionIntentId: expect.any(String),
                eventFields: expect.objectContaining({ invitedByUserName }),
              }),
            ],
          }),
        },
      ]);
    });

    it("emails the invitation to the new user", async () => {
      const details = newUserDetails();

      await createUser({ ...details, roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT] }).expect(201);
      await deliverPendingAutomationEmails(context.app, context.tenantId);

      expect(emailAdapter.getAllEmails().map(({ to }) => to)).toEqual([details.email]);
    });

    it("assigns the groups a new group manager manages", async () => {
      const group = await context.runAsTenant(context.tenantId, () =>
        createGroupFactory(context.db).create({ name: "Managed group" }),
      );

      const response = await createUser({
        ...newUserDetails(),
        roleSlugs: [SYSTEM_ROLE_SLUGS.GROUP_MANAGER],
        managedGroupIds: [group.id],
      }).expect(201);

      const createdUser = await getUser(response.body.data.id);

      expect(createdUser.body.data.managedGroups).toEqual([
        { id: group.id, name: "Managed group" },
      ]);
    });

    it("creates nobody when a managed group does not exist", async () => {
      const details = newUserDetails();

      const response = await createUser({
        ...details,
        roleSlugs: [SYSTEM_ROLE_SLUGS.GROUP_MANAGER],
        managedGroupIds: [faker.string.uuid()],
      });

      expect(response).toMatchObject({
        status: 404,
        body: { message: "common.toast.notFound" },
      });
      expect(await findUsersByEmail(details.email)).toEqual([]);
    });

    it("creates nobody with the trainer role while live training is disabled", async () => {
      const details = newUserDetails();

      const response = await createUser({ ...details, roleSlugs: [SYSTEM_ROLE_SLUGS.TRAINER] });

      expect(response).toMatchObject({
        status: 400,
        body: { message: "adminUsersView.toast.trainerRoleRequiresLiveTraining" },
      });
      expect(await findUsersByEmail(details.email)).toEqual([]);
    });

    it("refuses an email that already belongs to a user", async () => {
      const details = newUserDetails();
      await createUser({ ...details, roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT] }).expect(201);

      const response = await createUser({
        ...newUserDetails(),
        email: details.email,
        roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT],
      });

      expect(response).toMatchObject({
        status: 409,
        body: { message: "registerView.toast.userAlreadyExists" },
      });
      expect(await findUsersByEmail(details.email)).toHaveLength(1);
    });

    it("refuses users without the user management permission", async () => {
      const student = await arrangeSignedInUserWithRole(context, SYSTEM_ROLE_SLUGS.STUDENT);

      await createUser(
        { ...newUserDetails(), roleSlugs: [SYSTEM_ROLE_SLUGS.STUDENT] },
        student.cookie,
      ).expect(403);
    });
  });
});
