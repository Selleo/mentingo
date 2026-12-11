import { ANNOUNCEMENT_AUDIENCES, ANNOUNCEMENT_STATUSES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { ViewAnnouncementEvent } from "src/events";
import { userAnnouncements } from "src/storage/schema";

import {
  arrangeDeliveredAnnouncement,
  arrangeGroupWithMembers,
  arrangeSignedInAnnouncementUser,
  asDefaultAnnouncementsTenant,
  buildAnnouncementBody,
  createAnnouncementAs,
  fetchAnnouncementInbox,
  fetchUnreadAnnouncementsCount,
} from "../../../test/helpers/announcements";
import {
  arrangeUserWithRole,
  createUserManagementTestContext,
  findOutboxPayloads,
  resetUserManagementTenant,
} from "../../../test/helpers/user-management";

import {
  EARLIER_READ_AT,
  UNCOUNTED_ANNOUNCEMENT_KINDS,
  UNCOUNTED_ANNOUNCEMENT_SCENARIOS,
} from "./announcements-read-state.scenarios";

import type {
  AnnouncementsTenant,
  SignedInAnnouncementUser,
} from "../../../test/helpers/announcements";
import type { UserManagementTestContext } from "../../../test/helpers/user-management";
import type { UUIDType } from "src/common";

type ArrangedReaders = {
  authorId: UUIDType;
  reader: SignedInAnnouncementUser;
  otherReader: SignedInAnnouncementUser;
};

type UncountedAnnouncementKind =
  (typeof UNCOUNTED_ANNOUNCEMENT_KINDS)[keyof typeof UNCOUNTED_ANNOUNCEMENT_KINDS];

describe("Announcement read state (e2e)", () => {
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

  const findReadStates = (announcementId: UUIDType) =>
    context.dbAdmin
      .select({
        userId: userAnnouncements.userId,
        isRead: userAnnouncements.isRead,
        readAt: userAnnouncements.readAt,
      })
      .from(userAnnouncements)
      .where(eq(userAnnouncements.announcementId, announcementId));

  const markAnnouncementAsRead = (reader: SignedInAnnouncementUser, announcementId: UUIDType) =>
    request(context.app.getHttpServer())
      .patch(`/api/announcements/${announcementId}/read`)
      .set("Cookie", reader.cookie);

  const markAllAnnouncementsAsRead = (reader: SignedInAnnouncementUser) =>
    request(context.app.getHttpServer())
      .patch("/api/announcements/read-all")
      .set("Cookie", reader.cookie)
      .expect(200);

  const arrangeUncountedAnnouncement = async (
    kind: UncountedAnnouncementKind,
    { authorId, reader, otherReader }: ArrangedReaders,
  ) =>
    match(kind)
      .with(UNCOUNTED_ANNOUNCEMENT_KINDS.ALREADY_READ, async () => {
        const announcement = await arrangeDeliveredAnnouncement(tenant, {
          authorId,
          recipientIds: [reader.user.id],
        });
        await context.dbAdmin
          .update(userAnnouncements)
          .set({ isRead: true, readAt: EARLIER_READ_AT })
          .where(eq(userAnnouncements.announcementId, announcement.id));

        return announcement;
      })
      .with(UNCOUNTED_ANNOUNCEMENT_KINDS.SCHEDULED, () =>
        arrangeDeliveredAnnouncement(
          tenant,
          { authorId, recipientIds: [reader.user.id] },
          {
            status: ANNOUNCEMENT_STATUSES.SCHEDULED,
            scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
            publishedAt: null,
          },
        ),
      )
      .with(UNCOUNTED_ANNOUNCEMENT_KINDS.DELETED, () =>
        arrangeDeliveredAnnouncement(
          tenant,
          { authorId, recipientIds: [reader.user.id] },
          {
            deletedAt: new Date().toISOString(),
          },
        ),
      )
      .with(UNCOUNTED_ANNOUNCEMENT_KINDS.DELIVERED_TO_SOMEONE_ELSE, () =>
        arrangeDeliveredAnnouncement(tenant, { authorId, recipientIds: [otherReader.user.id] }),
      )
      .exhaustive();

  const arrangeReaders = async (): Promise<ArrangedReaders> => ({
    authorId: (await arrangeUserWithRole(tenant, SYSTEM_ROLE_SLUGS.ADMIN)).id,
    reader: await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT),
    otherReader: await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT),
  });

  it.each(UNCOUNTED_ANNOUNCEMENT_SCENARIOS)(
    "does not count $kind announcement as unread",
    async ({ kind }) => {
      const readers = await arrangeReaders();
      await arrangeDeliveredAnnouncement(tenant, {
        authorId: readers.authorId,
        recipientIds: [readers.reader.user.id],
      });
      await arrangeUncountedAnnouncement(kind, readers);

      expect(await fetchUnreadAnnouncementsCount(tenant, readers.reader)).toBe(1);
    },
  );

  it.each(UNCOUNTED_ANNOUNCEMENT_SCENARIOS)(
    "leaves $kind announcement untouched when marking everything as read",
    async ({ kind }) => {
      const readers = await arrangeReaders();
      const { authorId, reader } = readers;
      const countedAnnouncement = await arrangeDeliveredAnnouncement(tenant, {
        authorId,
        recipientIds: [reader.user.id],
      });
      const uncountedAnnouncement = await arrangeUncountedAnnouncement(kind, readers);
      const readStatesBefore = await findReadStates(uncountedAnnouncement.id);

      const response = await markAllAnnouncementsAsRead(reader);

      expect(response.body.data).toEqual({ updatedCount: 1 });
      expect(await findReadStates(uncountedAnnouncement.id)).toEqual(readStatesBefore);
      expect(await findReadStates(countedAnnouncement.id)).toEqual([
        { userId: reader.user.id, isRead: true, readAt: expect.any(String) },
      ]);
    },
  );

  it("updates nothing when everything is already read", async () => {
    const { authorId, reader } = await arrangeReaders();
    await arrangeDeliveredAnnouncement(tenant, { authorId, recipientIds: [reader.user.id] });
    await markAllAnnouncementsAsRead(reader);

    const response = await markAllAnnouncementsAsRead(reader);

    expect(response.body.data).toEqual({ updatedCount: 0 });
    expect(await fetchUnreadAnnouncementsCount(tenant, reader)).toBe(0);
  });

  it("marks one announcement as read only for the reader", async () => {
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const { reader, otherReader } = await arrangeReaders();
    const readAnnouncement = await createAnnouncementAs(tenant, author, buildAnnouncementBody());
    const unreadAnnouncement = await createAnnouncementAs(tenant, author, buildAnnouncementBody());

    const response = await markAnnouncementAsRead(reader, readAnnouncement.id).expect(200);

    expect(response.body.data).toMatchObject({
      announcementId: readAnnouncement.id,
      userId: reader.user.id,
      isRead: true,
      readAt: expect.any(String),
    });
    expect(await fetchUnreadAnnouncementsCount(tenant, reader)).toBe(1);
    expect(await fetchUnreadAnnouncementsCount(tenant, otherReader)).toBe(2);
    const inbox = await fetchAnnouncementInbox(tenant, reader);
    expect(inbox.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: readAnnouncement.id, isRead: true }),
        expect.objectContaining({ id: unreadAnnouncement.id, isRead: false }),
      ]),
    );
  });

  it("records who viewed the announcement and its audience", async () => {
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const { reader } = await arrangeReaders();
    const announcement = await createAnnouncementAs(tenant, author, buildAnnouncementBody());

    await markAnnouncementAsRead(reader, announcement.id).expect(200);

    expect(await findOutboxPayloads(context, ViewAnnouncementEvent)).toEqual([
      {
        announcementReadData: {
          announcementId: announcement.id,
          actor: expect.objectContaining({ userId: reader.user.id }),
          context: { audience: ANNOUNCEMENT_AUDIENCES.ALL_USERS },
        },
      },
    ]);
  });

  it("refuses to mark an announcement that was not delivered to the reader", async () => {
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const { reader, otherReader } = await arrangeReaders();
    const group = await arrangeGroupWithMembers(tenant, [otherReader.user.id]);
    const announcement = await createAnnouncementAs(
      tenant,
      author,
      buildAnnouncementBody({ groupId: group.id }),
    );

    const response = await markAnnouncementAsRead(reader, announcement.id).expect(400);

    expect(response.body.message).toBe("announcements.toast.markAsReadFailed");
    expect(
      await context.dbAdmin
        .select({ userId: userAnnouncements.userId })
        .from(userAnnouncements)
        .where(
          and(
            eq(userAnnouncements.announcementId, announcement.id),
            eq(userAnnouncements.userId, reader.user.id),
          ),
        ),
    ).toEqual([]);
    expect(await findOutboxPayloads(context, ViewAnnouncementEvent)).toEqual([]);
  });

  it("refuses to mark a deleted announcement as read", async () => {
    const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
    const reader = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
    const announcement = await createAnnouncementAs(tenant, author, buildAnnouncementBody());
    await request(context.app.getHttpServer())
      .delete(`/api/announcements/${announcement.id}`)
      .set("Cookie", author.cookie)
      .expect(200);

    const response = await markAnnouncementAsRead(reader, announcement.id).expect(400);

    expect(response.body.message).toBe("announcements.toast.notFound");
    expect(await findReadStates(announcement.id)).toEqual([
      { userId: reader.user.id, isRead: false, readAt: null },
    ]);
  });
});
