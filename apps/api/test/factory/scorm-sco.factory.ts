import { faker } from "@faker-js/faker";
import { Factory } from "fishery";

import { scormScos } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type ScormScoTest = Omit<InferInsertModel<typeof scormScos>, "tenantId">;

export const createScormScoFactory = (db: DatabasePg) =>
  Factory.define<ScormScoTest, never, InferSelectModel<typeof scormScos>>(({ onCreate }) => {
    onCreate(async (scormSco) => {
      const [inserted] = await db.insert(scormScos).values(scormSco).returning();

      return inserted;
    });

    const identifier = `sco-${faker.string.alphanumeric(8)}`;

    return {
      id: faker.string.uuid(),
      packageId: "",
      lessonId: "",
      identifier,
      title: faker.commerce.productName(),
      launchPath: `${identifier}/index.html`,
      displayOrder: 1,
    };
  });
