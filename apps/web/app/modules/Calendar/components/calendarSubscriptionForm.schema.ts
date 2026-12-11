import {
  CALENDAR_SUBSCRIPTION_COLOR_PATTERN,
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES,
} from "@repo/shared";
import { match } from "ts-pattern";
import { z } from "zod";

import type { TFunction } from "i18next";

const optionSchema = z.object({ value: z.string(), label: z.string() }).passthrough();

export const getCalendarSubscriptionFormSchema = (t: TFunction, isFeedUrlRequired: boolean) =>
  z
    .object({
      name: z.string().trim().min(1, t("calendarSubscription.validation.nameRequired")).max(100),
      feedUrl: isFeedUrlRequired
        ? z.string().trim().min(1, t("calendarSubscription.validation.feedUrlRequired"))
        : z.string().trim(),
      defaultColor: z.string().regex(new RegExp(CALENDAR_SUBSCRIPTION_COLOR_PATTERN)),
      isAlwaysVisible: z.boolean(),
      visibilityScope: z.nativeEnum(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES),
      groups: z.array(optionSchema),
      users: z.array(optionSchema),
    })
    .superRefine((values, context) => {
      const missingTargetField = match(values.visibilityScope)
        .with(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.GROUPS, () =>
          values.groups.length ? null : "groups",
        )
        .with(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.USERS, () =>
          values.users.length ? null : "users",
        )
        .with(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES.EVERYONE, () => null)
        .exhaustive();

      if (!missingTargetField) return;

      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: [missingTargetField],
        message: t("calendarSubscription.validation.targetsRequired"),
      });
    });
