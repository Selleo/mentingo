import {
  CALENDAR_SUBSCRIPTION_COLOR_PATTERN,
  CALENDAR_SUBSCRIPTION_ERROR_CODES,
  CALENDAR_SUBSCRIPTION_STATUSES,
  CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES,
} from "@repo/shared";
import { Type, type Static } from "@sinclair/typebox";

import { baseResponse, UUIDSchema } from "src/common";

export const calendarSubscriptionColorSchema = Type.String({
  pattern: CALENDAR_SUBSCRIPTION_COLOR_PATTERN,
});

const calendarSubscriptionNameSchema = Type.String({
  minLength: 1,
  maxLength: 100,
  pattern: "\\S",
});

const calendarSubscriptionFeedUrlSchema = Type.String({ minLength: 1, maxLength: 2048 });

export const createCalendarSubscriptionSchema = Type.Object({
  name: calendarSubscriptionNameSchema,
  feedUrl: calendarSubscriptionFeedUrlSchema,
  defaultColor: calendarSubscriptionColorSchema,
  isAlwaysVisible: Type.Boolean(),
  visibilityScope: Type.Enum(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES),
  groupIds: Type.Array(UUIDSchema),
  userIds: Type.Array(UUIDSchema),
});

export const updateCalendarSubscriptionSchema = Type.Object({
  name: calendarSubscriptionNameSchema,
  feedUrl: Type.Optional(calendarSubscriptionFeedUrlSchema),
  defaultColor: calendarSubscriptionColorSchema,
  isAlwaysVisible: Type.Boolean(),
  visibilityScope: Type.Enum(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES),
  groupIds: Type.Array(UUIDSchema),
  userIds: Type.Array(UUIDSchema),
});

export const calendarSubscriptionGroupTargetSchema = Type.Object({
  id: UUIDSchema,
  name: Type.String(),
});

export const calendarSubscriptionUserTargetSchema = Type.Object({
  id: UUIDSchema,
  fullName: Type.Union([Type.String(), Type.Null()]),
  email: Type.String(),
});

export const calendarSubscriptionSchema = Type.Object({
  id: UUIDSchema,
  name: Type.String(),
  feedHost: Type.String(),
  defaultColor: Type.String(),
  isAlwaysVisible: Type.Boolean(),
  visibilityScope: Type.Enum(CALENDAR_SUBSCRIPTION_VISIBILITY_SCOPES),
  groups: Type.Array(calendarSubscriptionGroupTargetSchema),
  users: Type.Array(calendarSubscriptionUserTargetSchema),
  status: Type.Enum(CALENDAR_SUBSCRIPTION_STATUSES),
  errorCode: Type.Union([Type.Enum(CALENDAR_SUBSCRIPTION_ERROR_CODES), Type.Null()]),
  lastSuccessfulSyncAt: Type.Union([Type.String(), Type.Null()]),
  createdAt: Type.String(),
});

export const calendarSubscriptionIdSchema = Type.Object({ id: UUIDSchema });

export const visibleCalendarSubscriptionSchema = Type.Object({
  id: UUIDSchema,
  name: Type.String(),
  color: Type.String(),
  defaultColor: Type.String(),
  isVisible: Type.Boolean(),
  isAlwaysVisible: Type.Boolean(),
});

export const updateCalendarSubscriptionPreferencesSchema = Type.Object({
  isVisible: Type.Optional(Type.Boolean()),
  color: Type.Optional(Type.Union([calendarSubscriptionColorSchema, Type.Null()])),
});

export const calendarSubscriptionListResponseSchema = baseResponse(
  Type.Array(calendarSubscriptionSchema),
);
export const calendarSubscriptionIdResponseSchema = baseResponse(calendarSubscriptionIdSchema);
export const visibleCalendarSubscriptionListResponseSchema = baseResponse(
  Type.Array(visibleCalendarSubscriptionSchema),
);

export type CreateCalendarSubscriptionBody = Static<typeof createCalendarSubscriptionSchema>;
export type UpdateCalendarSubscriptionBody = Static<typeof updateCalendarSubscriptionSchema>;
export type CalendarSubscriptionResponse = Static<typeof calendarSubscriptionSchema>;
export type CalendarSubscriptionGroupTarget = Static<typeof calendarSubscriptionGroupTargetSchema>;
export type CalendarSubscriptionUserTarget = Static<typeof calendarSubscriptionUserTargetSchema>;
export type CalendarSubscriptionIdResponse = Static<typeof calendarSubscriptionIdSchema>;
export type VisibleCalendarSubscription = Static<typeof visibleCalendarSubscriptionSchema>;
export type UpdateCalendarSubscriptionPreferencesBody = Static<
  typeof updateCalendarSubscriptionPreferencesSchema
>;
