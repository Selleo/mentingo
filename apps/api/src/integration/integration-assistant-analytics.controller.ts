import { Controller, ForbiddenException, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { PERMISSIONS } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { Validate } from "nestjs-typebox";

import { BaseResponse, baseResponse, UUIDSchema } from "src/common";
import { Public } from "src/common/decorators/public.decorator";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { PermissionsGuard } from "src/common/guards/permissions.guard";
import { hasPermission } from "src/common/permissions/permission.utils";
import { CurrentUserType } from "src/common/types/current-user.type";

import { IntegrationKeyTenant } from "./decorators/integration-key-tenant.decorator";
import { IntegrationApiKeyGuard } from "./guards/integration-api-key.guard";
import { IntegrationKeyTenantContext } from "./integration.types";
import { IntegrationAssistantAnalyticsRepository } from "./repositories/integration-assistant-analytics.repository";
import {
  assistantInventorySchema,
  assistantTurnsSchema,
} from "./schemas/integration-assistant-analytics.schema";

@ApiExcludeController()
@Public()
@Controller("integration/assistant-analytics")
@UseGuards(IntegrationApiKeyGuard, PermissionsGuard)
@RequirePermission(PERMISSIONS.INTEGRATION_API_USE)
export class IntegrationAssistantAnalyticsController {
  constructor(
    private readonly integrationAssistantAnalyticsRepository: IntegrationAssistantAnalyticsRepository,
  ) {}

  private authorize(actor: CurrentUserType, key: IntegrationKeyTenantContext) {
    if (
      (!key.isManaging && key.tenantId !== actor.tenantId) ||
      !hasPermission(actor.permissions, PERMISSIONS.INTEGRATION_KEY_MANAGE)
    )
      throw new ForbiddenException("auth.error.missingPermission");
  }

  @Get()
  @Validate({
    request: [
      { type: "query", name: "after", schema: Type.Optional(UUIDSchema) },
      { type: "query", name: "thread", schema: Type.Optional(UUIDSchema) },
    ],
    response: baseResponse(assistantInventorySchema),
  })
  async inventory(
    @Query("after") after: string | undefined,
    @Query("thread") thread: string | undefined,
    @CurrentUser() actor: CurrentUserType,
    @IntegrationKeyTenant() key: IntegrationKeyTenantContext,
  ) {
    this.authorize(actor, key);
    return new BaseResponse(
      await this.integrationAssistantAnalyticsRepository.listThreadRevisions(
        actor.tenantId,
        after,
        thread,
      ),
    );
  }

  @Get(":threadId/turns")
  @Validate({
    request: [
      { type: "param", name: "threadId", schema: UUIDSchema },
      {
        type: "query",
        name: "offset",
        schema: Type.Optional(Type.String({ pattern: "^[0-9]{1,10}$" })),
      },
    ],
    response: baseResponse(assistantTurnsSchema),
  })
  async turns(
    @Param("threadId") threadId: string,
    @Query("offset") offset: string | undefined,
    @CurrentUser() actor: CurrentUserType,
    @IntegrationKeyTenant() key: IntegrationKeyTenantContext,
  ) {
    this.authorize(actor, key);
    const turns = await this.integrationAssistantAnalyticsRepository.listTurns(
      actor.tenantId,
      threadId,
      Number(offset ?? 0),
    );
    return new BaseResponse({ tenantId: actor.tenantId, threadId, turns });
  }
}
