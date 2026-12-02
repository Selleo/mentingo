import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { and, desc, eq, or, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { courseAuthoringExportHash } from "src/luma/course-authoring-export-hash";
import { DB } from "src/storage/db/db.providers";
import { liveCreatorReceipts, liveCreatorSessions } from "src/storage/schema";

import type { CreatorDomain, CreatorItem, CreatorOpen } from "./live-creators.schema";
import type { CurrentUserType } from "src/common/types/current-user.type";

// Older rows can contain the serialized array as a JSON string inside the JSONB baseline.
function restoreProjection(baseline: Record<string, unknown>): Record<string, unknown> {
  if (typeof baseline.projectedItems !== "string") return baseline;
  try {
    const projectedItems: unknown = JSON.parse(baseline.projectedItems);
    if (Array.isArray(projectedItems)) return { ...baseline, projectedItems };
  } catch {
    // Invalid persisted data must still fail validation.
  }
  throw new BadRequestException("creator.invalidItems");
}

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
      ...(input.personScopeId ? { personScopeId: input.personScopeId } : {}),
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
    return { ...session, baseline: restoreProjection(session.baseline) };
  }

  async storeProjectedItems(id: string, actor: CurrentUserType, items: CreatorItem[]) {
    const table = liveCreatorSessions;
    await this.db
      .update(table)
      .set({
        baseline: sql`jsonb_set(${table.baseline}, '{projectedItems}', ${JSON.stringify(items)}::text::jsonb)`,
      })
      .where(
        and(eq(table.id, id), eq(table.ownerId, actor.userId), eq(table.tenantId, actor.tenantId)),
      );
  }

  async history(
    domain: CreatorDomain,
    actor: CurrentUserType,
    search: string,
    offset: number,
    includeHandoffs: boolean,
  ) {
    const sessions = liveCreatorSessions;
    const title = sql<string>`coalesce(nullif(${sessions.baseline}->>'historyTitle',''), left(${sessions.baseline}->>'brief', 120), '')`;
    const rows = await this.db
      .select({
        sessionId: sessions.id,
        title,
        createdAt: sessions.createdAt,
        lastActivityAt: sessions.updatedAt,
        targetId: sessions.targetId,
      })
      .from(sessions)

      .where(
        and(
          eq(sessions.domain, domain),
          eq(sessions.tenantId, actor.tenantId),
          eq(sessions.ownerId, actor.userId),

          includeHandoffs
            ? undefined
            : sql`coalesce(jsonb_array_length(${sessions.baseline}->'context'->'history'),0) = 0`,
          search ? sql`strpos(lower(${title}),lower(${search})) > 0` : undefined,
        ),
      )
      .orderBy(desc(sessions.updatedAt), desc(sessions.id))
      .offset(offset)
      .limit(26);
    return { sessions: rows.slice(0, 25), hasMore: rows.length > 25 };
  }

  async markActivity(sessionId: string, actor: CurrentUserType, firstPrompt: string) {
    const table = liveCreatorSessions;
    await this.db
      .update(table)
      .set({
        baseline: sql`jsonb_set(${table.baseline}, '{historyTitle}', to_jsonb(coalesce(nullif(${
          table.baseline
        }->>'historyTitle',''), nullif(left(${
          table.baseline
        }->>'brief',120),''), ${firstPrompt.slice(0, 120)}::text)))`,
      })
      .where(
        and(
          eq(table.id, sessionId),
          eq(table.tenantId, actor.tenantId),
          eq(table.ownerId, actor.userId),
        ),
      );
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
    return { ...session, baseline: restoreProjection(session.baseline) };
  }

  async isApplied(sessionId: string, tenantId: string) {
    const [row] = await this.db
      .select({ id: liveCreatorReceipts.id })
      .from(liveCreatorReceipts)
      .where(
        and(
          eq(liveCreatorReceipts.sessionId, sessionId),
          eq(liveCreatorReceipts.tenantId, tenantId),
        ),
      )
      .limit(1);
    return Boolean(row);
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
