import { SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { announcements } from "src/storage/schema";

import {
  arrangeGroupWithMembers,
  arrangeOtherAnnouncementsTenant,
  arrangeSignedInAnnouncementUser,
  asDefaultAnnouncementsTenant,
  buildAnnouncementBody,
  createAnnouncementAs,
  fetchAnnouncementInbox,
  fetchUnreadAnnouncementsCount,
  findAnnouncementRecipientIds,
  sortedIds,
} from "../../../test/helpers/announcements";
import {
  arrangeUserWithRole,
  createUserManagementTestContext,
  resetUserManagementTenant,
} from "../../../test/helpers/user-management";

import {
  ANNOUNCEMENT_AUDIENCE_SCENARIOS,
  ANNOUNCEMENT_TARGETS,
  AUDIENCE_MEMBERS,
  CROSS_TENANT_ACTIONS,
  CROSS_TENANT_ACTION_SCENARIOS,
} from "./announcements-audience.scenarios";

import type {
  AnnouncementsTenant,
  SignedInAnnouncementUser,
} from "../../../test/helpers/announcements";
import type { UserManagementTestContext } from "../../../test/helpers/user-management";

describe("Announcement audiences (e2e)", () => {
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

  const arrangeAudience = async () => {
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const groupMember = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
    const outsider = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
    const deletedMember = await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.STUDENT, {
      deletedAt: new Date().toISOString(),
    });
    const group = await arrangeGroupWithMembers(tenant, [groupMember.id, deletedMember.id]);
    const emptyGroup = await arrangeGroupWithMembers(tenant, []);

    return {
      author,
      group,
      emptyGroup,
      memberIds: {
        [AUDIENCE_MEMBERS.GROUP_MEMBER]: groupMember.id,
        [AUDIENCE_MEMBERS.OUTSIDER]: outsider.id,
      },
    };
  };

  it.each(ANNOUNCEMENT_AUDIENCE_SCENARIOS)(
    "delivers an announcement for $target to $recipients",
    async ({ target, expectedAudience, expectedRecipients }) => {
      const { author, group, emptyGroup, memberIds } = await arrangeAudience();
      const groupId = match(target)
        .with(ANNOUNCEMENT_TARGETS.EVERYONE, () => null)
        .with(ANNOUNCEMENT_TARGETS.GROUP, () => group.id)
        .with(ANNOUNCEMENT_TARGETS.EMPTY_GROUP, () => emptyGroup.id)
        .exhaustive();

      const announcement = await createAnnouncementAs(
        tenant,
        author,
        buildAnnouncementBody({ groupId }),
      );

      expect(announcement).toMatchObject({ audience: expectedAudience, authorId: author.user.id });
      expect(await findAnnouncementRecipientIds(tenant, announcement.id)).toEqual(
        sortedIds(...expectedRecipients.map((member) => memberIds[member])),
      );
    },
  );

  it("delivers an announcement for everyone only to users of the author's organization", async () => {
    const otherTenant = await arrangeOtherAnnouncementsTenant(context);
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const student = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
    const otherStudent = await arrangeSignedInAnnouncementUser(
      otherTenant,
      SYSTEM_ROLE_SLUGS.STUDENT,
    );

    const announcement = await createAnnouncementAs(tenant, author, buildAnnouncementBody());

    expect(await findAnnouncementRecipientIds(tenant, announcement.id)).toEqual([student.user.id]);
    expect(await fetchUnreadAnnouncementsCount(otherTenant, otherStudent)).toBe(0);
    expect(await fetchAnnouncementInbox(otherTenant, otherStudent)).toMatchObject({
      data: [],
      pagination: { totalItems: 0 },
    });
  });

  it("lists to an admin only the announcements of their own organization", async () => {
    const otherTenant = await arrangeOtherAnnouncementsTenant(context);
    const admin = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const otherAdmin = await arrangeSignedInAnnouncementUser(otherTenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const ownAnnouncement = await createAnnouncementAs(tenant, admin, buildAnnouncementBody());
    const otherAnnouncement = await createAnnouncementAs(
      otherTenant,
      otherAdmin,
      buildAnnouncementBody(),
    );

    const listedIds = await Promise.all(
      [admin, otherAdmin].map(async (viewer) => {
        const response = await request(context.app.getHttpServer())
          .get("/api/announcements")
          .set("Cookie", viewer.cookie)
          .expect(200);

        return response.body.data.map(({ id }: { id: string }) => id);
      }),
    );

    expect(listedIds).toEqual([[ownAnnouncement.id], [otherAnnouncement.id]]);
  });

  it.each(CROSS_TENANT_ACTION_SCENARIOS)(
    "refuses to $action an announcement of another organization",
    async ({ action, actorRole }) => {
      const otherTenant = await arrangeOtherAnnouncementsTenant(context);
      const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
      const student = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
      const outsider = await arrangeSignedInAnnouncementUser(otherTenant, actorRole);
      const announcement = await createAnnouncementAs(tenant, author, buildAnnouncementBody());

      const response = await sendCrossTenantAction(action, announcement.id, outsider);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe("announcements.toast.notFound");
      const [storedAnnouncement] = await context.dbAdmin
        .select({ deletedAt: announcements.deletedAt })
        .from(announcements)
        .where(eq(announcements.id, announcement.id));
      expect(storedAnnouncement).toEqual({ deletedAt: null });
      expect(await fetchUnreadAnnouncementsCount(tenant, student)).toBe(1);
    },
  );

  const sendCrossTenantAction = (
    action: (typeof CROSS_TENANT_ACTIONS)[keyof typeof CROSS_TENANT_ACTIONS],
    announcementId: string,
    actor: SignedInAnnouncementUser,
  ) =>
    match(action)
      .with(CROSS_TENANT_ACTIONS.DELETE, () =>
        request(context.app.getHttpServer())
          .delete(`/api/announcements/${announcementId}`)
          .set("Cookie", actor.cookie),
      )
      .with(CROSS_TENANT_ACTIONS.MARK_AS_READ, () =>
        request(context.app.getHttpServer())
          .patch(`/api/announcements/${announcementId}/read`)
          .set("Cookie", actor.cookie),
      )
      .exhaustive();
});
