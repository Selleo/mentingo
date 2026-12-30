import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { PERMISSIONS } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Validate } from "nestjs-typebox";

import { BaseResponse, baseResponse, PaginatedResponse, paginatedResponse } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { ManagingTenantAdminGuard } from "src/common/guards/managing-tenant-admin.guard";
import { PermissionsGuard } from "src/common/guards/permissions.guard";

import {
  deadOutboxEventsSchema,
  ReplayDeadOutboxEventsBody,
  replayDeadOutboxEventsSchema,
  replayedOutboxEventsSchema,
} from "./dead-outbox-events.schema";
import { DeadOutboxEventsService } from "./dead-outbox-events.service";

import type {
  DeadOutboxEventsResponse,
  ReplayedOutboxEventsResponse,
} from "./dead-outbox-events.schema";

@Controller("super-admin/dead-outbox-events")
@UseGuards(PermissionsGuard, ManagingTenantAdminGuard)
@RequirePermission(PERMISSIONS.TENANT_MANAGE)
export class DeadOutboxEventsController {
  constructor(private readonly deadOutboxEventsService: DeadOutboxEventsService) {}

  @Get()
  @Validate({
    request: [
      { type: "query", name: "page", schema: Type.Optional(Type.Integer({ minimum: 1 })) },
      {
        type: "query",
        name: "perPage",
        schema: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
      },
    ],
    response: paginatedResponse(deadOutboxEventsSchema),
  })
  async listDeadOutboxEvents(
    @Query("page") page?: number,
    @Query("perPage") perPage?: number,
  ): Promise<PaginatedResponse<DeadOutboxEventsResponse>> {
    return new PaginatedResponse(await this.deadOutboxEventsService.listDeadEvents(page, perPage));
  }

  @Post("replay")
  @HttpCode(HttpStatus.OK)
  @Validate({
    request: [{ type: "body", schema: replayDeadOutboxEventsSchema }],
    response: baseResponse(replayedOutboxEventsSchema),
  })
  async replayDeadOutboxEvents(
    @Body() { eventIds }: ReplayDeadOutboxEventsBody,
    @CurrentUser("userId") actorId: string,
  ): Promise<BaseResponse<ReplayedOutboxEventsResponse>> {
    return new BaseResponse(await this.deadOutboxEventsService.replayDeadEvents(eventIds, actorId));
  }
}
