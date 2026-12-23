import { Inject, Injectable, NotFoundException, ConflictException } from "@nestjs/common";
import { ALLOWED_VIDEO_FILE_TYPES } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { dbAls } from "src/storage/db/db-als.store";
import { DB } from "src/storage/db/db.providers";
import { resources, resourceEntity, tenants } from "src/storage/schema";

import type { VideoResource } from "./transcript.types";

@Injectable()
export class TranscriptRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}
  async tenantOrigin() {
    const tenantId = dbAls.getStore()?.tenantId;
    if (!tenantId) throw new NotFoundException();
    const [tenant] = await this.db
      .select({ host: tenants.host })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);
    if (!tenant?.host) throw new NotFoundException();
    return new URL(tenant.host).origin;
  }

  async isVideo(resourceId: string) {
    const tenantId = dbAls.getStore()?.tenantId;
    if (!tenantId) return false;
    const [item] = await this.db
      .select({ contentType: resources.contentType })
      .from(resources)
      .where(
        and(
          eq(resources.id, resourceId),
          eq(resources.tenantId, tenantId),
          eq(resources.archived, false),
        ),
      );
    return !!item && ALLOWED_VIDEO_FILE_TYPES.includes(item.contentType);
  }
  async video(resourceId: string): Promise<VideoResource> {
    const tenantId = dbAls.getStore()?.tenantId;
    if (!tenantId) throw new NotFoundException();
    const [video] = await this.db
      .select()
      .from(resources)
      .where(
        and(
          eq(resources.id, resourceId),
          eq(resources.tenantId, tenantId),
          eq(resources.archived, false),
        ),
      );
    if (!video || !ALLOWED_VIDEO_FILE_TYPES.includes(video.contentType))
      throw new NotFoundException();
    return video;
  }
  bindings(video: VideoResource) {
    return this.db
      .selectDistinct({ entityType: resourceEntity.entityType, entityId: resourceEntity.entityId })
      .from(resourceEntity)
      .where(
        and(eq(resourceEntity.resourceId, video.id), eq(resourceEntity.tenantId, video.tenantId)),
      );
  }
  async transition(video: VideoResource, state: NonNullable<VideoResource["videoTranscript"]>) {
    const [updated] = await this.db
      .update(resources)
      .set({
        videoTranscript: sql`${JSON.stringify(state)}::text::jsonb`,
        // Derived translations do not change the original search passages.
        updatedAt:
          video.videoTranscript?.revision === state.revision
            ? sql`${resources.updatedAt}`
            : sql`clock_timestamp()`,
      })
      .where(
        and(
          eq(resources.id, video.id),
          eq(resources.tenantId, video.tenantId),
          eq(resources.archived, false),
          eq(resources.reference, video.reference),
          sql`${resources.videoTranscript} IS NOT DISTINCT FROM ${
            video.videoTranscript ? JSON.stringify(video.videoTranscript) : null
          }::text::jsonb`,
        ),
      )
      .returning({ id: resources.id });
    if (!updated) throw new ConflictException();
  }
}
