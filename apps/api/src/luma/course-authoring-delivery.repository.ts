import { Inject, Injectable } from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { secrets } from "src/storage/schema";

import type { Subscriber } from "./course-authoring-delivery.types";
import type { PgColumn } from "drizzle-orm/pg-core";

// Expire health on the database clock so a dead replica cannot suppress recovery.
export function needsRecovery(binding: PgColumn, tenantId: string) {
  return sql`NOT EXISTS (SELECT 1 FROM ${secrets} WHERE ${secrets.tenantId}=${tenantId}
    AND ${secrets.secretName} LIKE 'authoring-proof-%'
    AND ${secrets.metadata}->>'bindingId'=${binding}::text
    AND (${secrets.metadata}->>'healthyUntil')::timestamptz > now())`;
}

@Injectable()
export class CourseAuthoringDeliveryRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async renew(sub: Subscriber, owner: string, healthy: boolean) {
    const metadata = secrets.metadata;
    const rows = await this.db
      .update(secrets)
      .set({
        metadata: sql`${metadata} || jsonb_build_object(
      'owner',${owner}::text,'until', now()+interval '30 seconds',
      'healthyUntil',case when ${healthy}::boolean then now()+interval '20 seconds' else now() end)`,
      })
      .where(
        and(
          eq(secrets.tenantId, sub.tenantId),
          eq(secrets.id, sub.id),
          sql`${metadata}->>'group'=${sub.group} AND ${metadata}->>'bindingId'=${sub.member.bindingId}
          AND (${metadata}->>'owner'=${owner} OR ${metadata}->>'until' IS NULL OR (${metadata}->>'until')::timestamptz<=now())`,
        ),
      )
      .returning({ id: secrets.id });
    return rows.length === 1;
  }
}
