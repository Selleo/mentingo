import { Inject, Injectable } from "@nestjs/common";
import {
  ASSISTANT_CREATOR_DOMAINS,
  ASSISTANT_MESSAGE_ROLES,
  ASSISTANT_MESSAGE_STATUSES,
  ASSISTANT_RUN_STATUSES,
} from "@repo/shared";
import { and, asc, eq, exists, gt, inArray, max, not, sql } from "drizzle-orm";

import {
  ASSISTANT_CREATOR_HANDOFF_MESSAGE_LIMIT,
  getAssistantMessageOrder,
} from "src/assistant/assistant-message-order";
import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { assistantMessages, assistantRuns, assistantThreads } from "src/storage/schema";

const INVENTORY_PAGE_SIZE = 32;
const TURNS_PAGE_SIZE = 2;
const HANDOFF_LOOKAHEAD = ASSISTANT_CREATOR_HANDOFF_MESSAGE_LIMIT - 1;
const TRANSFERRED_DOMAINS = ASSISTANT_CREATOR_DOMAINS.filter((domain) => domain !== "courses");

@Injectable()
export class IntegrationAssistantAnalyticsRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  async listThreadRevisions(tenantId: string, after?: string, threadId?: string) {
    const latestMessage = this.db
      .select({ updatedAt: max(assistantMessages.updatedAt) })
      .from(assistantMessages)
      .where(
        and(
          eq(assistantMessages.tenantId, tenantId),
          eq(assistantMessages.threadId, assistantThreads.id),
        ),
      );
    const activeRun = this.db
      .select({ id: assistantRuns.id })
      .from(assistantRuns)
      .where(
        and(
          eq(assistantRuns.tenantId, tenantId),
          eq(assistantRuns.threadId, assistantThreads.id),
          inArray(assistantRuns.status, [
            ASSISTANT_RUN_STATUSES.PENDING,
            ASSISTANT_RUN_STATUSES.RUNNING,
          ]),
        ),
      );
    const threads = await this.db
      .select({
        id: assistantThreads.id,
        actorId: assistantThreads.userId,
        // Keep microseconds in the synchronization cursor across JSON round trips.
        activityAt: sql<string>`to_char(greatest(${assistantThreads.updatedAt}, (${latestMessage})) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        busy: exists(activeRun).mapWith(Boolean),
      })
      .from(assistantThreads)
      .where(
        and(
          eq(assistantThreads.tenantId, tenantId),
          threadId ? eq(assistantThreads.id, threadId) : undefined,
          after ? gt(assistantThreads.id, after) : undefined,
        ),
      )
      .orderBy(asc(assistantThreads.id))
      .limit(INVENTORY_PAGE_SIZE + 1);

    return {
      tenantId,
      more: threads.length > INVENTORY_PAGE_SIZE,
      threads: threads.slice(0, INVENTORY_PAGE_SIZE),
    };
  }

  async listTurns(tenantId: string, threadId: string, offset: number) {
    const handoff = sql<string | null>`${assistantMessages.creatorAction}->>'domain'`;
    const transferredToCreator = and(
      eq(sql`${assistantMessages.creatorAction}->>'opened'`, "true"),
      inArray(handoff, TRANSFERRED_DOMAINS),
    );
    const messageOrder = sql.join(getAssistantMessageOrder("asc"), sql`, `);
    // The handoff can include the 99 preceding messages. Compute membership before paging.
    const ordered = this.db.$with("ordered_assistant_turns").as(
      this.db
        .select({
          id: assistantMessages.id,
          role: assistantMessages.role,
          text: assistantMessages.text,
          createdAt: assistantMessages.createdAt,
          handoff: handoff.as("handoff"),
          transferred: sql<boolean | null>`bool_or(${transferredToCreator}) OVER (
            ORDER BY ${messageOrder}
            ROWS BETWEEN CURRENT ROW AND ${HANDOFF_LOOKAHEAD} FOLLOWING
          )`.as("transferred"),
        })
        .from(assistantMessages)
        .where(
          and(
            eq(assistantMessages.tenantId, tenantId),
            eq(assistantMessages.threadId, threadId),
            eq(assistantMessages.status, ASSISTANT_MESSAGE_STATUSES.COMPLETE),
          ),
        ),
    );
    return this.db
      .with(ordered)
      .select({
        id: ordered.id,
        role: ordered.role,
        text: ordered.text,
        handoff: ordered.handoff,
        capabilities: assistantRuns.capabilitySnapshot,
      })
      .from(ordered)
      .leftJoin(
        assistantRuns,
        and(
          eq(assistantRuns.tenantId, tenantId),
          eq(assistantRuns.threadId, threadId),
          eq(assistantRuns.userMessageId, ordered.id),
        ),
      )
      .where(and(sql`${ordered.transferred} IS NOT TRUE`, not(eq(sql`trim(${ordered.text})`, ""))))
      .orderBy(
        asc(ordered.createdAt),
        asc(sql`CASE WHEN ${ordered.role} = ${ASSISTANT_MESSAGE_ROLES.USER} THEN 0 ELSE 1 END`),
        asc(ordered.id),
      )
      .limit(TURNS_PAGE_SIZE)
      .offset(offset);
  }
}
