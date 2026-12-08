import { SUPPORTED_LANGUAGES, SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import { match } from "ts-pattern";

import { ANNOUNCEMENTS_PAGE_SIZE } from "src/announcements/constants/announcementPagination.constants";
import { userAnnouncements } from "src/storage/schema";

import {
  announcementTranslation,
  arrangeDeliveredAnnouncement,
  arrangeSignedInAnnouncementUser,
  asDefaultAnnouncementsTenant,
  buildAnnouncementBody,
  createAnnouncementAs,
  fetchAnnouncementInbox,
} from "../../../test/helpers/announcements";
import { getFutureScheduleStep } from "../../../test/helpers/live-training";
import {
  createUserManagementTestContext,
  resetUserManagementTenant,
} from "../../../test/helpers/user-management";

import {
  ANY_STATUS,
  INBOX_ANNOUNCEMENT_CONTENT,
  INBOX_ANNOUNCEMENTS,
  INBOX_FILTER_SCENARIOS,
  LISTING_VIEWERS,
  MANAGED_ANNOUNCEMENTS,
  MANAGEMENT_STATUS_SCENARIOS,
  PAGED_ENDPOINTS,
} from "./announcements-listing.scenarios";

import type {
  AnnouncementInboxQuery,
  AnnouncementsTenant,
  SignedInAnnouncementUser,
} from "../../../test/helpers/announcements";
import type { UserManagementTestContext } from "../../../test/helpers/user-management";
import type { UUIDType } from "src/common";

type ListedAnnouncement = { id: UUIDType; title: string; content: string };

const HOUR_MS = 60 * 60 * 1000;

describe("Announcement listings (e2e)", () => {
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

  const fetchListing = async (
    endpoint: string,
    viewer: SignedInAnnouncementUser,
    query: AnnouncementInboxQuery = {},
  ) => {
    const response = await request(context.app.getHttpServer())
      .get(endpoint)
      .query(query)
      .set("Cookie", viewer.cookie)
      .expect(200);

    return response.body;
  };

  const idsOf = (announcements: ListedAnnouncement[]) => announcements.map(({ id }) => id);

  const arrangeAnnouncementsHoursApart = async (
    authorId: UUIDType,
    reader: SignedInAnnouncementUser,
    count: number,
  ) => {
    const announcementIds: UUIDType[] = [];

    for (let hoursAgo = count; hoursAgo >= 1; hoursAgo--) {
      const announcement = await arrangeDeliveredAnnouncement(
        tenant,
        { authorId, recipientIds: [reader.user.id] },
        { createdAt: new Date(Date.now() - hoursAgo * HOUR_MS).toISOString() },
      );
      announcementIds.unshift(announcement.id);
    }

    return announcementIds;
  };

  describe("inbox filters", () => {
    const arrangeInbox = async () => {
      const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
      const reader = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
      const announcementIds = new Map<string, UUIDType>();

      for (const name of Object.values(INBOX_ANNOUNCEMENTS)) {
        const { title, content, hoursAgo, isRead } = INBOX_ANNOUNCEMENT_CONTENT[name];
        const announcement = await arrangeDeliveredAnnouncement(
          tenant,
          { authorId: author.user.id, recipientIds: [reader.user.id] },
          {
            title,
            content,
            availableLocales: [SUPPORTED_LANGUAGES.EN, SUPPORTED_LANGUAGES.PL],
            createdAt: new Date(Date.now() - hoursAgo * HOUR_MS).toISOString(),
          },
        );
        await context.dbAdmin
          .update(userAnnouncements)
          .set({ isRead })
          .where(
            and(
              eq(userAnnouncements.announcementId, announcement.id),
              eq(userAnnouncements.userId, reader.user.id),
            ),
          );
        announcementIds.set(name, announcement.id);
      }

      return { reader, announcementIds };
    };

    it.each(INBOX_FILTER_SCENARIOS)("filters the inbox by $filter", async ({ query, expected }) => {
      const { reader, announcementIds } = await arrangeInbox();

      const inbox = await fetchAnnouncementInbox(tenant, reader, query);

      expect(idsOf(inbox.data)).toEqual(expected.map((name) => announcementIds.get(name)));
      expect(inbox.pagination.totalItems).toBe(expected.length);
    });
  });

  describe("pagination", () => {
    it.each(PAGED_ENDPOINTS)("pages the $listing newest first", async ({ endpoint }) => {
      const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
      const reader = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
      const [newestId, middleId, oldestId] = await arrangeAnnouncementsHoursApart(
        author.user.id,
        reader,
        3,
      );

      const firstPage = await fetchListing(endpoint, reader, { page: 1, perPage: 2 });
      const secondPage = await fetchListing(endpoint, reader, { page: 2, perPage: 2 });

      expect({ ids: idsOf(firstPage.data), pagination: firstPage.pagination }).toEqual({
        ids: [newestId, middleId],
        pagination: { page: 1, perPage: 2, totalItems: 3 },
      });
      expect({ ids: idsOf(secondPage.data), pagination: secondPage.pagination }).toEqual({
        ids: [oldestId],
        pagination: { page: 2, perPage: 2, totalItems: 3 },
      });
    });

    it.each(PAGED_ENDPOINTS)(
      "never returns more than one page of announcements from the $listing",
      async ({ endpoint }) => {
        const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
        const reader = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
        await arrangeAnnouncementsHoursApart(author.user.id, reader, ANNOUNCEMENTS_PAGE_SIZE + 1);

        const listing = await fetchListing(endpoint, reader, {
          perPage: ANNOUNCEMENTS_PAGE_SIZE * 2,
        });

        expect(listing.data).toHaveLength(ANNOUNCEMENTS_PAGE_SIZE);
        expect(listing.pagination).toEqual({
          page: 1,
          perPage: ANNOUNCEMENTS_PAGE_SIZE,
          totalItems: ANNOUNCEMENTS_PAGE_SIZE + 1,
        });
      },
    );
  });

  describe("translations", () => {
    it.each(PAGED_ENDPOINTS)(
      "shows the requested translation in the $listing and falls back to the base language",
      async ({ endpoint }) => {
        const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
        const reader = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
        const englishOnly = await createAnnouncementAs(
          tenant,
          author,
          buildAnnouncementBody({
            translations: [announcementTranslation(SUPPORTED_LANGUAGES.EN, "English only")],
          }),
        );
        const translated = await createAnnouncementAs(
          tenant,
          author,
          buildAnnouncementBody({
            translations: [
              announcementTranslation(SUPPORTED_LANGUAGES.EN, "English title"),
              announcementTranslation(SUPPORTED_LANGUAGES.PL, "Polski tytul"),
            ],
          }),
        );

        const listing = await fetchListing(endpoint, reader, { language: SUPPORTED_LANGUAGES.PL });

        expect(listing.data).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: englishOnly.id,
              title: "English only",
              content: "English only content",
            }),
            expect.objectContaining({
              id: translated.id,
              title: "Polski tytul",
              content: "Polski tytul content",
            }),
          ]),
        );
      },
    );
  });

  describe("announcement list", () => {
    const arrangeManagedAnnouncements = async () => {
      const author = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.ADMIN);
      const student = await arrangeSignedInAnnouncementUser(tenant, SYSTEM_ROLE_SLUGS.STUDENT);
      const published = await createAnnouncementAs(tenant, author, buildAnnouncementBody());
      const scheduled = await createAnnouncementAs(
        tenant,
        author,
        buildAnnouncementBody({ scheduledAt: getFutureScheduleStep(30) }),
      );

      return {
        author,
        viewers: { [LISTING_VIEWERS.AUTHOR]: author, [LISTING_VIEWERS.STUDENT]: student },
        announcementIds: {
          [MANAGED_ANNOUNCEMENTS.PUBLISHED]: published.id,
          [MANAGED_ANNOUNCEMENTS.SCHEDULED]: scheduled.id,
        },
      };
    };

    it.each(MANAGEMENT_STATUS_SCENARIOS)(
      "lists $status announcements to the $viewer",
      async ({ viewer, status, expected }) => {
        const { viewers, announcementIds } = await arrangeManagedAnnouncements();
        const query = match(status)
          .with(ANY_STATUS, () => ({}))
          .otherwise((requestedStatus) => ({ status: requestedStatus }));

        const listing = await fetchListing("/api/announcements", viewers[viewer], query);

        expect(idsOf(listing.data)).toEqual(expected.map((name) => announcementIds[name]));
      },
    );

    it("drops deleted announcements from the list", async () => {
      const { author, announcementIds } = await arrangeManagedAnnouncements();
      await request(context.app.getHttpServer())
        .delete(`/api/announcements/${announcementIds[MANAGED_ANNOUNCEMENTS.PUBLISHED]}`)
        .set("Cookie", author.cookie)
        .expect(200);

      const listing = await fetchListing("/api/announcements", author);

      expect({ ids: idsOf(listing.data), totalItems: listing.pagination.totalItems }).toEqual({
        ids: [announcementIds[MANAGED_ANNOUNCEMENTS.SCHEDULED]],
        totalItems: 1,
      });
    });
  });
});
