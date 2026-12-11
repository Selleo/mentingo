import { faker } from "@faker-js/faker";
import { LIVE_TRAINING_SESSION_STATUSES } from "@repo/shared";
import { Factory } from "fishery";

import { liveTrainingSessions } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type LiveTrainingSessionTest = Omit<
  InferInsertModel<typeof liveTrainingSessions>,
  "tenantId"
>;

export const createLiveTrainingSessionFactory = (db: DatabasePg) =>
  Factory.define<LiveTrainingSessionTest, never, InferSelectModel<typeof liveTrainingSessions>>(
    ({ onCreate }) => {
      onCreate(async (session) => {
        const [inserted] = await db.insert(liveTrainingSessions).values(session).returning();

        return inserted;
      });

      return {
        id: faker.string.uuid(),
        liveTrainingId: "",
        status: LIVE_TRAINING_SESSION_STATUSES.ACTIVE,
        startedAt: new Date().toISOString(),
        livekitRoomName: `lt_${faker.string.uuid()}`,
      };
    },
  );
