import { SYSTEM_ROLE_SLUGS } from "@repo/shared";
import request from "supertest";
import { match } from "ts-pattern";

import { announcements } from "src/storage/schema";

import {
  arrangeDeliveredAnnouncement,
  arrangeSignedInAnnouncementUser,
  asDefaultAnnouncementsTenant,
  buildAnnouncementBody,
} from "../../../test/helpers/announcements";
import {
  arrangeUserWithRole,
  createUserManagementTestContext,
  resetUserManagementTenant,
} from "../../../test/helpers/user-management";

import { ANNOUNCEMENT_ACTIONS, ROLE_ACCESS_SCENARIOS } from "./announcements-permissions.scenarios";

import type { AnnouncementsTenant } from "../../../test/helpers/announcements";
import type { UserManagementTestContext } from "../../../test/helpers/user-management";

describe("Announcement permissions (e2e)", () => {
  let context: UserManagementTestContext;
  let tenant: AnnouncementsTenant;

  beforeAll(async () => {
    context = await createUserManagementTestContext();
    tenant = asDefaultAnnouncementsTenant(context);
  });

  beforeEach(async () => {
    await resetUserManagementTenant(context);
  });

  afterEach(async () => {
    await resetUserManagementTenant(context);
  });

  afterAll(async () => {
    await context.app.close();
  });

  const countActiveAnnouncements = async () => {
    const rows = await context.dbAdmin
      .select({ deletedAt: announcements.deletedAt })
      .from(announcements);

    return rows.filter(({ deletedAt }) => deletedAt === null).length;
  };

  it.each(ROLE_ACCESS_SCENARIOS)(
    "$role $allowed $action",
    async ({ role, action, expectedStatus }) => {
      const author = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
      const actor = await arrangeSignedInAnnouncementUser(tenant, role);
      const announcement = await arrangeDeliveredAnnouncement(tenant, {
        authorId: author.id,
        recipientIds: [actor.user.id],
      });
      const server = context.app.getHttpServer();

      const response = await match(action)
        .with(ANNOUNCEMENT_ACTIONS.LIST, () =>
          request(server).get("/api/announcements").set("Cookie", actor.cookie),
        )
        .with(ANNOUNCEMENT_ACTIONS.READ_INBOX, () =>
          request(server).get("/api/announcements/user/me").set("Cookie", actor.cookie),
        )
        .with(ANNOUNCEMENT_ACTIONS.CREATE, () =>
          request(server)
            .post("/api/announcements")
            .set("Cookie", actor.cookie)
            .send(buildAnnouncementBody()),
        )
        .with(ANNOUNCEMENT_ACTIONS.DELETE, () =>
          request(server)
            .delete(`/api/announcements/${announcement.id}`)
            .set("Cookie", actor.cookie),
        )
        .exhaustive();

      expect(response.status).toBe(expectedStatus);
      const expectedActiveAnnouncements = match({ action, expectedStatus })
        .with({ action: ANNOUNCEMENT_ACTIONS.CREATE, expectedStatus: 201 }, () => 2)
        .with({ action: ANNOUNCEMENT_ACTIONS.DELETE, expectedStatus: 200 }, () => 0)
        .otherwise(() => 1);
      expect(await countActiveAnnouncements()).toBe(expectedActiveAnnouncements);
    },
  );
});
