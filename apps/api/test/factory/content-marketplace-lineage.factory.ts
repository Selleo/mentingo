import { faker } from "@faker-js/faker";
import { Factory } from "fishery";

import { contentMarketplaceCourseLineages } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type ContentMarketplaceLineageTest = Omit<
  InferInsertModel<typeof contentMarketplaceCourseLineages>,
  "tenantId"
>;

/** Marks a course as added from the content marketplace; call `create` inside the tenant's context. */
export const createContentMarketplaceLineageFactory = (db: DatabasePg) =>
  Factory.define<
    ContentMarketplaceLineageTest,
    Record<string, never>,
    InferSelectModel<typeof contentMarketplaceCourseLineages>
  >(({ onCreate }) => {
    onCreate(async (lineage) => {
      const [inserted] = await db
        .insert(contentMarketplaceCourseLineages)
        .values(lineage)
        .returning();

      return inserted;
    });

    return {
      id: faker.string.uuid(),
      courseId: "",
      listingId: faker.string.uuid(),
      versionId: faker.string.uuid(),
      acquisitionId: faker.string.uuid(),
    };
  });
