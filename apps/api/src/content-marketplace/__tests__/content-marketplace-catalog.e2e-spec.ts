import { randomUUID } from "node:crypto";

import request from "supertest";
import { match } from "ts-pattern";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createContentMarketplaceLineageFactory } from "../../../test/factory/content-marketplace-lineage.factory";
import { createCourseFactory } from "../../../test/factory/course.factory";
import { createUserFactory } from "../../../test/factory/user.factory";
import {
  buildMarketplaceListing,
  connectTenantToMarketplace,
  FAKE_MARKETPLACE_METHODS,
  startFakeContentMarketplace,
  type FakeContentMarketplace,
} from "../../../test/helpers/content-marketplace-plugin";
import { cookieFor, truncateAllTables } from "../../../test/helpers/test-helpers";
import { CONTENT_MARKETPLACE_ERRORS } from "../content-marketplace.constants";

import {
  CATALOG_CATEGORIES,
  COPIED_COURSE_CASES,
  LISTING_OUTLINE,
  LISTING_READS,
  MARKETPLACE_AVAILABILITY_CASES,
  MARKETPLACE_UNAVAILABILITY,
  MARKETPLACE_UNAVAILABLE_CASES,
  PLUGIN_ERROR_CASES,
  TENANT_COPY_STATES,
  THUMBNAIL_CONTENT_TYPE,
} from "./content-marketplace-catalog.scenarios";

import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { ContentMarketplaceListing } from "src/content-marketplace/schemas/content-marketplace.schema";

type CopiedCourseCase = (typeof COPIED_COURSE_CASES)[number];
type ListingRead = (typeof LISTING_READS)[keyof typeof LISTING_READS];

const ACTOR_PASSWORD = "Marketplace-catalog-e2e-1!";

describe("Content marketplace catalog (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let tenantId: UUIDType;
  let runInTenant: <T>(work: () => Promise<T>) => Promise<T>;
  let marketplace: FakeContentMarketplace;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true });

    app = e2e.app;
    db = e2e.db;
    dbAdmin = e2e.dbAdmin;
    tenantId = e2e.defaultTenantId;
    runInTenant = (work) => e2e.runAsTenant(e2e.defaultTenantId, work);
    marketplace = await startFakeContentMarketplace();
  });

  beforeEach(async () => {
    marketplace.reset();
    await truncateAllTables(dbAdmin, db);
  });

  afterEach(async () => {
    await truncateAllTables(dbAdmin, db);
  });

  afterAll(async () => {
    await marketplace.close();
    await app.close();
  });

  const arrangeAdminCookie = async () => {
    const admin = await runInTenant(() =>
      createUserFactory(db)
        .withCredentials({ password: ACTOR_PASSWORD })
        .withAdminSettings(db)
        .create({ tenantId }),
    );

    return cookieFor(admin, app);
  };

  const arrangeConnectedAdminCookie = async () => {
    await runInTenant(() => connectTenantToMarketplace(app, marketplace));

    return arrangeAdminCookie();
  };

  const getFromMarketplace = (cookie: string, path: string) =>
    request(app.getHttpServer()).get(`/api/content-marketplace${path}`).set("Cookie", cookie);

  const respondWithListing = (listing: ContentMarketplaceListing) =>
    marketplace.respondTo(FAKE_MARKETPLACE_METHODS.GET, `/listings/${listing.id}`, {
      status: 200,
      json: listing,
    });

  /** Seeds the tenant's course for the listing in the given state and returns its ID, if any. */
  const arrangeTenantCopy = (
    listing: ContentMarketplaceListing,
    state: CopiedCourseCase["state"],
  ) =>
    runInTenant(async () => {
      const author = await createUserFactory(db).create({ tenantId });
      const arrangeCourseWithLineage = async (originalId: UUIDType | null, versionId: UUIDType) => {
        const course = await createCourseFactory(db).create({ authorId: author.id, originalId });
        await createContentMarketplaceLineageFactory(db).create({
          courseId: course.id,
          listingId: listing.id,
          versionId,
        });

        return course.id;
      };

      return match(state)
        .with(TENANT_COPY_STATES.NOT_COPIED, async () => undefined)
        .with(TENANT_COPY_STATES.COPIED_AT_CURRENT_VERSION, () =>
          arrangeCourseWithLineage(randomUUID(), listing.versionId),
        )
        .with(TENANT_COPY_STATES.COPIED_AT_OLDER_VERSION, () =>
          arrangeCourseWithLineage(randomUUID(), randomUUID()),
        )
        .with(TENANT_COPY_STATES.ONLY_DUPLICATED, () =>
          arrangeCourseWithLineage(null, listing.versionId),
        )
        .exhaustive();
    });

  const toListingPath = (read: ListingRead, listingId: UUIDType) =>
    match(read)
      .with(LISTING_READS.DETAILS, () => ({
        apiPath: `/listings/${listingId}`,
        pluginPath: `/listings/${listingId}`,
      }))
      .with(LISTING_READS.OUTLINE, () => ({
        apiPath: `/listings/${listingId}/outline?language=en`,
        pluginPath: `/listings/${listingId}/outline`,
      }))
      .with(LISTING_READS.THUMBNAIL, () => ({
        apiPath: `/listings/${listingId}/thumbnail`,
        pluginPath: `/listings/${listingId}/thumbnail`,
      }))
      .exhaustive();

  describe("availability", () => {
    it.each(MARKETPLACE_AVAILABILITY_CASES)(
      "reports enabled: $enabled when the plugin $plugin",
      async ({ reply, enabled }) => {
        const cookie = await arrangeConnectedAdminCookie();
        marketplace.respondTo(FAKE_MARKETPLACE_METHODS.GET, "/configuration", reply);

        const response = await getFromMarketplace(cookie, "/configuration").expect(200);

        expect(response.body.data).toEqual({ enabled });
      },
    );

    it("reports the marketplace off without calling the plugin when the tenant is not connected", async () => {
      const cookie = await arrangeAdminCookie();

      const response = await getFromMarketplace(cookie, "/configuration").expect(200);

      expect(response.body.data).toEqual({ enabled: false });
      expect(marketplace.requests).toEqual([]);
    });

    it.each(MARKETPLACE_UNAVAILABLE_CASES)(
      "refuses to browse when the tenant $tenant",
      async ({ tenant }) => {
        const cookie = await match(tenant)
          .with(MARKETPLACE_UNAVAILABILITY.NOT_CONNECTED, () => arrangeAdminCookie())
          .with(MARKETPLACE_UNAVAILABILITY.DISABLED, () => {
            marketplace.disableMarketplace();

            return arrangeConnectedAdminCookie();
          })
          .exhaustive();

        const response = await getFromMarketplace(cookie, "/listings").expect(403);

        expect(response.body.message).toBe(CONTENT_MARKETPLACE_ERRORS.UNAVAILABLE);
        expect(marketplace.findRequests(FAKE_MARKETPLACE_METHODS.GET, "/catalog")).toEqual([]);
      },
    );

    it("refuses users who are not allowed to browse the marketplace", async () => {
      await runInTenant(() => connectTenantToMarketplace(app, marketplace));
      const student = await runInTenant(() =>
        createUserFactory(db)
          .withCredentials({ password: ACTOR_PASSWORD })
          .withUserSettings(db)
          .create({ tenantId }),
      );

      const response = await getFromMarketplace(await cookieFor(student, app), "/listings").expect(
        403,
      );

      expect(response.body.message).toBe("auth.error.missingPermission");
      expect(marketplace.requests).toEqual([]);
    });
  });

  describe("browsing", () => {
    it("asks the plugin for the requested catalog page on behalf of the tenant", async () => {
      const cookie = await arrangeConnectedAdminCookie();
      const listing = buildMarketplaceListing();
      marketplace.respondTo(FAKE_MARKETPLACE_METHODS.GET, "/catalog", {
        status: 200,
        json: { data: [listing], pagination: { totalItems: 1, page: 2, perPage: 5 } },
      });

      const response = await getFromMarketplace(
        cookie,
        "/listings?keyword=%20safety%20&category=Safety&sortBy=title&page=2&perPage=5",
      ).expect(200);

      expect(response.body).toEqual({
        data: [{ ...listing, copiedCourse: null }],
        pagination: { totalItems: 1, page: 2, perPage: 5 },
      });
      expect(marketplace.findRequests(FAKE_MARKETPLACE_METHODS.GET, "/catalog")).toEqual([
        {
          method: FAKE_MARKETPLACE_METHODS.GET,
          path: "/catalog?keyword=safety&category=Safety&sortBy=title&page=2&perPage=5",
          authorization: `Bearer ${marketplace.apiKey}`,
          tenantId,
          body: undefined,
        },
      ]);
    });

    it("asks for the first page of twenty listings by default", async () => {
      const cookie = await arrangeConnectedAdminCookie();
      marketplace.respondTo(FAKE_MARKETPLACE_METHODS.GET, "/catalog", {
        status: 200,
        json: { data: [], pagination: { totalItems: 0, page: 1, perPage: 20 } },
      });

      await getFromMarketplace(cookie, "/listings").expect(200);

      expect(marketplace.findRequests(FAKE_MARKETPLACE_METHODS.GET, "/catalog")).toMatchObject([
        { path: "/catalog?page=1&perPage=20" },
      ]);
    });

    it.each(COPIED_COURSE_CASES)(
      "shows a listing $state with copied: $isCopied and outdated: $isOutdated",
      async ({ state, isCopied, isOutdated }) => {
        const cookie = await arrangeConnectedAdminCookie();
        const listing = buildMarketplaceListing();
        const courseId = await arrangeTenantCopy(listing, state);
        respondWithListing(listing);

        const response = await getFromMarketplace(cookie, `/listings/${listing.id}`).expect(200);

        expect(response.body.data).toEqual({
          ...listing,
          copiedCourse: isCopied ? { id: courseId, isOutdated } : null,
        });
      },
    );

    it("lists the catalog categories for the filters", async () => {
      const cookie = await arrangeConnectedAdminCookie();
      marketplace.respondTo(FAKE_MARKETPLACE_METHODS.GET, "/catalog/filters", {
        status: 200,
        json: { categories: CATALOG_CATEGORIES },
      });

      const response = await getFromMarketplace(cookie, "/filter-options").expect(200);

      expect(response.body.data).toEqual({ categories: CATALOG_CATEGORIES });
    });

    it("previews a listing's outline in the requested language", async () => {
      const cookie = await arrangeConnectedAdminCookie();
      const listingId = randomUUID();
      marketplace.respondTo(FAKE_MARKETPLACE_METHODS.GET, `/listings/${listingId}/outline`, {
        status: 200,
        json: LISTING_OUTLINE,
      });

      const response = await getFromMarketplace(
        cookie,
        `/listings/${listingId}/outline?language=pl`,
      ).expect(200);

      expect(response.body.data).toEqual(LISTING_OUTLINE);
      expect(
        marketplace.findRequests(FAKE_MARKETPLACE_METHODS.GET, `/listings/${listingId}/outline`),
      ).toMatchObject([{ path: `/listings/${listingId}/outline?language=pl` }]);
    });

    it("streams a listing's thumbnail with a short private cache", async () => {
      const cookie = await arrangeConnectedAdminCookie();
      const listingId = randomUUID();
      const thumbnail = Buffer.from("fake-png-bytes");
      marketplace.respondTo(FAKE_MARKETPLACE_METHODS.GET, `/listings/${listingId}/thumbnail`, {
        status: 200,
        bytes: thumbnail,
        contentType: THUMBNAIL_CONTENT_TYPE,
      });

      const response = await getFromMarketplace(cookie, `/listings/${listingId}/thumbnail`).expect(
        200,
      );

      expect(response.headers).toMatchObject({
        "content-type": THUMBNAIL_CONTENT_TYPE,
        "content-length": String(thumbnail.length),
        "cache-control": "private, max-age=300",
      });
      expect(response.body).toEqual(thumbnail);
    });

    it("does not pass on a catalog page that breaks the marketplace contract", async () => {
      const cookie = await arrangeConnectedAdminCookie();
      marketplace.respondTo(FAKE_MARKETPLACE_METHODS.GET, "/catalog", {
        status: 200,
        json: { data: [{ id: "not-a-listing" }] },
      });

      const response = await getFromMarketplace(cookie, "/listings").expect(500);

      expect(JSON.stringify(response.body)).not.toContain("not-a-listing");
    });
  });

  describe("plugin errors", () => {
    it.each(PLUGIN_ERROR_CASES)(
      "answers $status $message when reading listing $read fails with $pluginStatus",
      async ({ read, pluginStatus, status, message }) => {
        const cookie = await arrangeConnectedAdminCookie();
        const { apiPath, pluginPath } = toListingPath(read, randomUUID());
        marketplace.respondTo(FAKE_MARKETPLACE_METHODS.GET, pluginPath, {
          status: pluginStatus,
          json: { error: "plugin-error" },
        });

        const response = await getFromMarketplace(cookie, apiPath).expect(status);

        expect(response.body.message).toBe(message);
      },
    );
  });
});
