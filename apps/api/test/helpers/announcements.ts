import { SUPPORTED_LANGUAGES, type SupportedLanguages, type SystemRoleSlug } from "@repo/shared";
import { asc, eq } from "drizzle-orm";
import request from "supertest";

import { announcements, userAnnouncements } from "src/storage/schema";

import { createAnnouncementFactory } from "../factory/announcement.factory";
import { createGroupFactory } from "../factory/group.factory";
import { createSettingsFactory } from "../factory/settings.factory";
import { createTenantFactory } from "../factory/tenant.factory";

import { DEFAULT_TEST_TENANT_HOST } from "./tenant-helpers";
import { cookieFor } from "./test-helpers";
import { arrangeUserWithRole, type UserManagementTestContext } from "./user-management";

import type { UserWithCredentials } from "../factory/user.factory";
import type { CreateAnnouncement } from "src/announcements/types/announcement.types";
import type { UUIDType } from "src/common";

export type AnnouncementsTenant = UserManagementTestContext & { host: string };

export type SignedInAnnouncementUser = { user: UserWithCredentials; cookie: string };

export type CreatedAnnouncement = { id: UUIDType; title: string; status: string };

export const asDefaultAnnouncementsTenant = (
  context: UserManagementTestContext,
): AnnouncementsTenant => ({ ...context, host: DEFAULT_TEST_TENANT_HOST });

/** Creates a second organization with its own global settings, sharing the app and connections. */
export async function arrangeOtherAnnouncementsTenant(
  context: UserManagementTestContext,
): Promise<AnnouncementsTenant> {
  const tenant = await createTenantFactory(context.dbAdmin).create();

  await context.runAsTenant(tenant.id, () =>
    createSettingsFactory(context.db).create({ userId: null }),
  );

  return { ...context, tenantId: tenant.id, host: tenant.host };
}

export async function arrangeSignedInAnnouncementUser(
  tenant: AnnouncementsTenant,
  roleSlug: SystemRoleSlug,
  overrides: Partial<UserWithCredentials> = {},
): Promise<SignedInAnnouncementUser> {
  const user = await arrangeUserWithRole(tenant, roleSlug, overrides);

  return { user, cookie: await cookieFor(user, tenant.app, tenant.host) };
}

export const announcementTranslation = (
  language: SupportedLanguages,
  title: string,
  content = `${title} content`,
) => ({ language, title, content });

export const buildAnnouncementBody = (
  overrides: Partial<CreateAnnouncement> = {},
): CreateAnnouncement => ({
  groupId: null,
  baseLanguage: SUPPORTED_LANGUAGES.EN,
  translations: [announcementTranslation(SUPPORTED_LANGUAGES.EN, "Announcement")],
  ...overrides,
});

export async function createAnnouncementAs(
  tenant: AnnouncementsTenant,
  author: SignedInAnnouncementUser,
  body: CreateAnnouncement,
): Promise<CreatedAnnouncement> {
  const response = await request(tenant.app.getHttpServer())
    .post("/api/announcements")
    .set("Cookie", author.cookie)
    .send(body)
    .expect(201);

  return response.body.data;
}

/** Recipients read through the admin connection, so rows written to any tenant are visible. */
export async function findAnnouncementRecipientIds(
  tenant: AnnouncementsTenant,
  announcementId: UUIDType,
) {
  const recipients = await tenant.dbAdmin
    .select({ userId: userAnnouncements.userId })
    .from(userAnnouncements)
    .where(eq(userAnnouncements.announcementId, announcementId))
    .orderBy(asc(userAnnouncements.userId));

  return recipients.map(({ userId }) => userId);
}

type DeliveredAnnouncementOverrides = Parameters<
  ReturnType<typeof createAnnouncementFactory>["create"]
>[0];

/** Seeds an announcement already delivered to the given users of the default organization. */
export async function arrangeDeliveredAnnouncement(
  tenant: AnnouncementsTenant,
  { authorId, recipientIds }: { authorId: UUIDType; recipientIds: UUIDType[] },
  overrides: DeliveredAnnouncementOverrides = {},
) {
  return tenant.runAsTenant(tenant.tenantId, () =>
    createAnnouncementFactory(tenant.db)
      .withUsers(recipientIds)
      .create({ authorId, ...overrides }),
  );
}

export async function arrangeGroupWithMembers(tenant: AnnouncementsTenant, memberIds: UUIDType[]) {
  return tenant.runAsTenant(tenant.tenantId, () =>
    createGroupFactory(tenant.db).withMembers(memberIds).create({ tenantId: tenant.tenantId }),
  );
}

export async function fetchUnreadAnnouncementsCount(
  tenant: AnnouncementsTenant,
  reader: SignedInAnnouncementUser,
): Promise<number> {
  const response = await request(tenant.app.getHttpServer())
    .get("/api/announcements/unread")
    .set("Cookie", reader.cookie)
    .expect(200);

  return response.body.data.unreadCount;
}

export type AnnouncementInboxQuery = Record<string, string | number>;

export async function fetchAnnouncementInbox(
  tenant: AnnouncementsTenant,
  reader: SignedInAnnouncementUser,
  query: AnnouncementInboxQuery = {},
) {
  const response = await request(tenant.app.getHttpServer())
    .get("/api/announcements/user/me")
    .query(query)
    .set("Cookie", reader.cookie)
    .expect(200);

  return response.body;
}

/** Moves a scheduled announcement's time into the past, as if its time had come. */
export async function makeScheduledAnnouncementDue(
  tenant: AnnouncementsTenant,
  announcementId: UUIDType,
) {
  await tenant.dbAdmin
    .update(announcements)
    .set({ scheduledAt: new Date(Date.now() - 60 * 1000).toISOString() })
    .where(eq(announcements.id, announcementId));
}

export const sortedIds = (...ids: UUIDType[]) => [...ids].sort();
