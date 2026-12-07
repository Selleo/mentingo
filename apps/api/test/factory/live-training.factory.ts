import { faker } from "@faker-js/faker";
import {
  LIVE_TRAINING_DELIVERY_TYPES,
  LIVE_TRAINING_STATUSES,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";
import { Factory } from "fishery";

import { buildJsonbFieldWithMultipleEntries } from "src/common/helpers/sqlHelpers";
import { calendarEvents, liveTrainings } from "src/storage/schema";

import { getFutureScheduleStep } from "../helpers/live-training";

import type { LocalizedText } from "@repo/shared";
import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type LiveTrainingTest = Omit<
  InferInsertModel<typeof liveTrainings>,
  "tenantId" | "calendarEventId"
> & {
  title: LocalizedText;
  startsAt: string;
  endsAt: string;
  timezone: string;
};

/** Seeds a live training together with the calendar event that holds its title and schedule. */
export const createLiveTrainingFactory = (db: DatabasePg) =>
  Factory.define<LiveTrainingTest, never, InferSelectModel<typeof liveTrainings>>(
    ({ onCreate }) => {
      onCreate(async ({ title, startsAt, endsAt, timezone, ...liveTraining }) => {
        const [calendarEvent] = await db
          .insert(calendarEvents)
          .values({
            uid: faker.string.uuid(),
            title: buildJsonbFieldWithMultipleEntries(title),
            startsAt,
            endsAt,
            timezone,
            organizerUserId: liveTraining.authorId,
            baseLanguage: liveTraining.baseLanguage,
            availableLocales: liveTraining.availableLocales,
          })
          .returning({ id: calendarEvents.id });

        const [inserted] = await db
          .insert(liveTrainings)
          .values({ ...liveTraining, calendarEventId: calendarEvent.id })
          .returning();

        return inserted;
      });

      return {
        authorId: "",
        title: { [SUPPORTED_LANGUAGES.EN]: faker.company.catchPhrase() },
        startsAt: getFutureScheduleStep(60),
        endsAt: getFutureScheduleStep(120),
        timezone: "Europe/Warsaw",
        baseLanguage: SUPPORTED_LANGUAGES.EN,
        availableLocales: [SUPPORTED_LANGUAGES.EN],
        deliveryType: LIVE_TRAINING_DELIVERY_TYPES.OFFLINE,
        status: LIVE_TRAINING_STATUSES.SCHEDULED,
      };
    },
  );
