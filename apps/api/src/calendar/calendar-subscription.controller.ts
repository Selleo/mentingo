import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { PERMISSIONS, type SupportedLanguages } from "@repo/shared";
import { Validate } from "nestjs-typebox";

import { BaseResponse, nullResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { PermissionsGuard } from "src/common/guards/permissions.guard";
import { CurrentUserType } from "src/common/types/current-user.type";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";

import {
  calendarSubscriptionIdResponseSchema,
  calendarSubscriptionListResponseSchema,
  createCalendarSubscriptionSchema,
  updateCalendarSubscriptionPreferencesSchema,
  updateCalendarSubscriptionSchema,
  visibleCalendarSubscriptionListResponseSchema,
  type CalendarSubscriptionIdResponse,
  type CalendarSubscriptionResponse,
  type CreateCalendarSubscriptionBody,
  type UpdateCalendarSubscriptionBody,
  type UpdateCalendarSubscriptionPreferencesBody,
  type VisibleCalendarSubscription,
} from "./schemas/calendar-subscription.schema";
import { CalendarSubscriptionService } from "./services/calendar-subscription.service";

@UseGuards(PermissionsGuard)
@Controller("calendar/subscriptions")
export class CalendarSubscriptionController {
  constructor(private readonly calendarSubscriptionService: CalendarSubscriptionService) {}

  @Get()
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "query", name: "language", schema: supportedLanguagesSchema }],
    response: calendarSubscriptionListResponseSchema,
  })
  async getCalendarSubscriptions(
    @Query("language") language: SupportedLanguages,
  ): Promise<BaseResponse<CalendarSubscriptionResponse[]>> {
    return new BaseResponse(await this.calendarSubscriptionService.listSubscriptions(language));
  }

  @Post()
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "body", schema: createCalendarSubscriptionSchema }],
    response: calendarSubscriptionIdResponseSchema,
  })
  async createCalendarSubscription(
    @Body() body: CreateCalendarSubscriptionBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<CalendarSubscriptionIdResponse>> {
    return new BaseResponse(
      await this.calendarSubscriptionService.createSubscription(body, currentUser),
    );
  }

  @Get("visible")
  @RequirePermission(PERMISSIONS.CALENDAR_READ)
  @Validate({ response: visibleCalendarSubscriptionListResponseSchema })
  async getVisibleCalendarSubscriptions(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<VisibleCalendarSubscription[]>> {
    return new BaseResponse(
      await this.calendarSubscriptionService.listVisibleSubscriptions(currentUser),
    );
  }

  @Patch(":subscriptionId")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [
      { type: "param", name: "subscriptionId", schema: UUIDSchema },
      { type: "body", schema: updateCalendarSubscriptionSchema },
    ],
    response: nullResponse(),
  })
  async updateCalendarSubscription(
    @Param("subscriptionId") subscriptionId: UUIDType,
    @Body() body: UpdateCalendarSubscriptionBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<null> {
    await this.calendarSubscriptionService.updateSubscription(subscriptionId, body, currentUser);
    return null;
  }

  @Delete(":subscriptionId")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "param", name: "subscriptionId", schema: UUIDSchema }],
    response: nullResponse(),
  })
  async deleteCalendarSubscription(
    @Param("subscriptionId") subscriptionId: UUIDType,
  ): Promise<null> {
    await this.calendarSubscriptionService.deleteSubscription(subscriptionId);
    return null;
  }

  @Post(":subscriptionId/sync")
  @RequirePermission(PERMISSIONS.SETTINGS_MANAGE)
  @Validate({
    request: [{ type: "param", name: "subscriptionId", schema: UUIDSchema }],
    response: nullResponse(),
  })
  async syncCalendarSubscription(
    @Param("subscriptionId") subscriptionId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<null> {
    await this.calendarSubscriptionService.requestManualSync(subscriptionId, currentUser);
    return null;
  }

  @Patch(":subscriptionId/preferences")
  @RequirePermission(PERMISSIONS.CALENDAR_READ)
  @Validate({
    request: [
      { type: "param", name: "subscriptionId", schema: UUIDSchema },
      { type: "body", schema: updateCalendarSubscriptionPreferencesSchema },
    ],
    response: nullResponse(),
  })
  async updateCalendarSubscriptionPreferences(
    @Param("subscriptionId") subscriptionId: UUIDType,
    @Body() body: UpdateCalendarSubscriptionPreferencesBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<null> {
    await this.calendarSubscriptionService.updatePreferences(subscriptionId, body, currentUser);
    return null;
  }
}
