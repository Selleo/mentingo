import {
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { ASSISTANT_MESSAGE_STATUSES, ASSISTANT_RUN_STATUSES, PERMISSIONS } from "@repo/shared";
import { Type } from "@sinclair/typebox";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { Validate } from "nestjs-typebox";

import { BaseResponse, baseResponse, UUIDSchema, DatabasePg } from "src/common";
import { Public } from "src/common/decorators/public.decorator";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { PermissionsGuard } from "src/common/guards/permissions.guard";
import { hasPermission } from "src/common/permissions/permission.utils";
import { CurrentUserType } from "src/common/types/current-user.type";
import { DB } from "src/storage/db/db.providers";
import { assistantThreads } from "src/storage/schema";

import { IntegrationKeyTenant } from "./decorators/integration-key-tenant.decorator";
import { IntegrationApiKeyGuard } from "./guards/integration-api-key.guard";
import { IntegrationKeyTenantContext } from "./integration.types";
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
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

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
    const threads = await this.db
      .select({
        id: assistantThreads.id,
        actorId: assistantThreads.userId,
        activityAt: sql<string>`to_char(greatest(${assistantThreads.updatedAt}, (select max(m.updated_at) from assistant_messages m where m.tenant_id=${assistantThreads.tenantId} and m.thread_id=${assistantThreads.id})) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        busy: sql<boolean>`exists(select 1 from assistant_runs r where r.tenant_id=${assistantThreads.tenantId} and r.thread_id=${assistantThreads.id} and r.status in (${ASSISTANT_RUN_STATUSES.PENDING},${ASSISTANT_RUN_STATUSES.RUNNING}))`,
      })
      .from(assistantThreads)
      .where(
        and(
          eq(assistantThreads.tenantId, actor.tenantId),
          thread ? eq(assistantThreads.id, thread) : undefined,
          after ? gt(assistantThreads.id, after) : undefined,
        ),
      )
      .orderBy(asc(assistantThreads.id))
      .limit(33);
    return new BaseResponse({
      tenantId: actor.tenantId,
      more: threads.length > 32,
      threads: threads.slice(0, 32),
    });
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
    // Core hands at most 100 complete messages to a live creator. Only that prefix belongs to the handoff.
    const rows = await this.db.execute(sql`
      WITH ordered AS (
        SELECT id, role, text, created_at, creator_action->>'domain' AS handoff,
          bool_or(creator_action->>'opened'='true' AND creator_action->>'domain' IN ('automations','competencies'))
            OVER (ORDER BY created_at, CASE role WHEN 'user' THEN 0 ELSE 1 END, id
                  ROWS BETWEEN CURRENT ROW AND 99 FOLLOWING) AS transferred
        FROM assistant_messages WHERE tenant_id=${actor.tenantId} AND thread_id=${threadId}
          AND status=${ASSISTANT_MESSAGE_STATUSES.COMPLETE}
      ) SELECT id,role,text,handoff, (SELECT capability_snapshot FROM assistant_runs r WHERE r.tenant_id=${actor.tenantId} AND r.user_message_id=ordered.id AND r.thread_id=${threadId} LIMIT 1) AS capabilities FROM ordered
        WHERE transferred IS NOT TRUE AND length(trim(text))>0
        ORDER BY created_at, CASE role WHEN 'user' THEN 0 ELSE 1 END, id LIMIT 2 OFFSET ${offset ?? 0}`);
    return new BaseResponse({
      tenantId: actor.tenantId,
      threadId,
      turns: rows.map((row) => ({
        id: String(row.id),
        role: String(row.role),
        text: String(row.text),
        capabilities:
          typeof row.capabilities === "string"
            ? JSON.parse(row.capabilities)
            : (row.capabilities ?? null),
        handoff: typeof row.handoff === "string" ? row.handoff : null,
      })),
    });
  }
}
