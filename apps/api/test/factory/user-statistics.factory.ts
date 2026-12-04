import { faker } from "@faker-js/faker";
import { Factory } from "fishery";

import { userStatistics } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type UserStatisticsTest = Omit<InferInsertModel<typeof userStatistics>, "tenantId">;

export const createUserStatisticsFactory = (db: DatabasePg) =>
  Factory.define<UserStatisticsTest, never, InferSelectModel<typeof userStatistics>>(
    ({ onCreate }) => {
      onCreate(async (statistics) => {
        const [inserted] = await db.insert(userStatistics).values(statistics).returning();

        return inserted;
      });

      return {
        id: faker.string.uuid(),
        userId: "",
        currentStreak: 0,
        longestStreak: 0,
        lastActivityDate: new Date(),
        activityHistory: {},
      };
    },
  );
