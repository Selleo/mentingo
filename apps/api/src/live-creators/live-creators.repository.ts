import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { and, eq, or } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { courseAuthoringExportHash } from "src/luma/course-authoring-export-hash";
import { DB } from "src/storage/db/db.providers";
import { liveCreatorReceipts, liveCreatorSessions } from "src/storage/schema";

import type { CreatorDomain, CreatorOpen } from "./live-creators.schema";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class LiveCreatorsRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async open(
    domain: CreatorDomain,
    input: CreatorOpen,
    actor: CurrentUserType,
    baseline: Record<string, unknown>,
  ) {
    const openHash = courseAuthoringExportHash({
      ...input,
      threadId: input.threadId ?? null,
      messageId: input.messageId ?? null,
      targetId: input.targetId ?? null,
    });
    const owner = { tenantId: actor.tenantId, ownerId: actor.userId };
    await this.db
      .insert(liveCreatorSessions)
      .values({
        ...owner,
        domain,
        language: input.language,
        commandId: input.commandId,
        targetId: input.targetId,
        baseline: { ...baseline, openHash },
      })
      .onConflictDoNothing();
    const [session] = await this.db
      .select()
      .from(liveCreatorSessions)
      .where(
        and(
          eq(liveCreatorSessions.tenantId, actor.tenantId),
          eq(liveCreatorSessions.ownerId, actor.userId),
          eq(liveCreatorSessions.commandId, input.commandId),
        ),
      );
    if (
      !session ||
      (session.baseline.openHash !== undefined && session.baseline.openHash !== openHash) ||
      session.domain !== domain ||
      session.targetId !== (input.targetId ?? null) ||
      session.language !== input.language ||
      session.baseline.brief !== input.brief
    ) {
      throw new ConflictException("creator.sessionConflict");
    }
    return session;
  }

  async owned(id: string, domain: CreatorDomain, actor: CurrentUserType) {
    const [session] = await this.db
      .select()
      .from(liveCreatorSessions)
      .where(
        and(
          eq(liveCreatorSessions.id, id),
          eq(liveCreatorSessions.domain, domain),
          eq(liveCreatorSessions.tenantId, actor.tenantId),
          eq(liveCreatorSessions.ownerId, actor.userId),
        ),
      );
    if (!session) throw new NotFoundException("creator.sessionNotFound");
    return session;
  }

  async receipt(id: string, sessionId: string, requestHash: string) {
    const [receipt] = await this.db
      .select()
      .from(liveCreatorReceipts)
      .where(or(eq(liveCreatorReceipts.id, id), eq(liveCreatorReceipts.sessionId, sessionId)));
    if (!receipt) return;
    if (receipt.id !== id || receipt.sessionId !== sessionId || receipt.requestHash !== requestHash)
      throw new ConflictException("creator.applicationConflict");
    return {
      applicationId: id,
      status: "applied" as const,
      targetId: receipt.targetId ?? undefined,
    };
  }

  async record(
    id: string,
    sessionId: string,
    requestHash: string,
    tenantId: string,
    targetId?: string,
  ) {
    await this.db
      .insert(liveCreatorReceipts)
      .values({ id, sessionId, requestHash, tenantId, targetId });
  }
}
