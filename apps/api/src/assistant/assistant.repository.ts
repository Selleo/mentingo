import { randomUUID } from "node:crypto";

import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import {
  ASSISTANT_MESSAGE_ROLES,
  ASSISTANT_MESSAGE_STATUSES,
  ASSISTANT_RUN_ACTIVITIES,
  ASSISTANT_RUN_STATUSES,
} from "@repo/shared";
import { and, asc, count, desc, eq, gt, ilike, inArray, isNotNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import {
  assistantMessages,
  assistantRuns,
  assistantThreads,
  tenants,
  users,
} from "src/storage/schema";

import {
  ASSISTANT_CREATOR_HANDOFF_MESSAGE_LIMIT,
  getAssistantMessageOrder,
} from "./assistant-message-order";

import type {
  AssistantActorIdentity,
  AssistantTenantState,
  AssistantPageInput,
  AssistantRunIdentity,
  AssistantRunCursor,
  AssistantRunCheckpoint,
  AssistantRunUpdate,
  AssistantSendOutcome,
} from "./assistant.types";
import type { AssistantCreatorDomain, SupportedLanguages } from "@repo/shared";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class AssistantRepository {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
  ) {}

  async findTenantState(tenantId: string): Promise<AssistantTenantState | undefined> {
    return this.tenantDbRunnerService.runWithTenant(tenantId, async () => {
      const [tenant] = await this.db
        .select({ host: tenants.host, status: tenants.status, accessEndsAt: tenants.accessEndsAt })
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1);
      return tenant;
    });
  }

  async isAccountActive(actor: AssistantActorIdentity): Promise<boolean> {
    return this.tenantDbRunnerService.runWithTenant(actor.tenantId, async () => {
      const [account] = await this.db
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.id, actor.userId),
            eq(users.tenantId, actor.tenantId),
            eq(users.archived, false),
            sql`${users.deletedAt} IS NULL`,
          ),
        )
        .limit(1);
      return Boolean(account);
    });
  }

  private owner(user: AssistantActorIdentity, threadId?: string) {
    return and(
      eq(assistantThreads.tenantId, user.tenantId),
      eq(assistantThreads.userId, user.userId),
      eq(assistantThreads.source, "mentingo"),
      threadId ? eq(assistantThreads.id, threadId) : undefined,
    );
  }

  async ownsThread(actor: AssistantActorIdentity, threadId: string): Promise<boolean> {
    const [thread] = await this.db
      .select({ id: assistantThreads.id })
      .from(assistantThreads)
      .where(this.owner(actor, threadId))
      .limit(1);
    return Boolean(thread);
  }

  async listThreads(
    user: CurrentUserType,
    input: AssistantPageInput & { archived?: boolean; query?: string },
  ) {
    const { page = 1, perPage = 30 } = input;
    const filter = and(
      this.owner(user),
      eq(assistantThreads.archived, input.archived ?? false),
      input.query
        ? ilike(assistantThreads.title, `%${input.query.replace(/[\\%_]/g, "\\$&")}%`)
        : undefined,
    );
    const [items, totals] = await Promise.all([
      this.db
        .select()
        .from(assistantThreads)
        .where(filter)
        .orderBy(desc(assistantThreads.updatedAt), desc(assistantThreads.id))
        .limit(perPage)
        .offset((page - 1) * perPage),
      this.db.select({ total: count() }).from(assistantThreads).where(filter),
    ]);
    return { items, page, perPage, totalItems: totals[0].total };
  }

  async createThread(
    user: CurrentUserType,
    input: { title?: string; language: SupportedLanguages },
  ) {
    const [thread] = await this.db
      .insert(assistantThreads)
      .values({
        tenantId: user.tenantId,
        userId: user.userId,
        title: input.title?.trim() || "New conversation",
        language: input.language,
      })
      .returning();
    return thread;
  }

  async getThread(user: CurrentUserType, threadId: string) {
    const [thread] = await this.db
      .select()
      .from(assistantThreads)
      .where(this.owner(user, threadId))
      .limit(1);
    if (!thread) throw new NotFoundException("common.toast.notFound");
    const [latestRun] = await this.db
      .select()
      .from(assistantRuns)
      .where(
        and(
          eq(assistantRuns.tenantId, user.tenantId),
          eq(assistantRuns.userId, user.userId),
          eq(assistantRuns.threadId, threadId),
        ),
      )
      .orderBy(desc(assistantRuns.createdAt), desc(assistantRuns.id))
      .limit(1);
    return { ...thread, latestRun: latestRun ?? null };
  }

  async updateThread(
    user: CurrentUserType,
    threadId: string,
    input: { title?: string; archived?: boolean },
  ) {
    await this.getThread(user, threadId);
    if (input.title === undefined && input.archived === undefined)
      return this.getThread(user, threadId);
    const [thread] = await this.db
      .update(assistantThreads)
      .set({ ...input, title: input.title?.trim(), updatedAt: new Date().toISOString() })
      .where(this.owner(user, threadId))
      .returning();
    if (!thread) throw new NotFoundException("common.toast.notFound");
    return this.getThread(user, threadId);
  }

  async listMessages(user: CurrentUserType, threadId: string, input: AssistantPageInput) {
    const thread = await this.getThread(user, threadId);
    const { page = 1, perPage = 50 } = input;
    const filter = and(
      eq(assistantMessages.tenantId, user.tenantId),
      eq(assistantMessages.threadId, threadId),
    );
    const [rows, totals] = await Promise.all([
      this.db
        .select()
        .from(assistantMessages)
        .where(filter)
        .orderBy(...getAssistantMessageOrder("desc"))
        .limit(perPage)
        .offset((page - 1) * perPage),
      this.db.select({ total: count() }).from(assistantMessages).where(filter),
    ]);
    return {
      items: rows.reverse(),
      page,
      perPage,
      totalItems: totals[0].total,
      latestRun: thread.latestRun,
    };
  }

  /** A handoff is anchored to the selected, completed message even in long-running threads. */
  async readCreatorHandoff(
    actor: CurrentUserType,
    threadId: string,
    messageId: string,
    domain: AssistantCreatorDomain,
  ) {
    const anchor = alias(assistantMessages, "handoff");
    const rows = await this.db
      .select({
        role: assistantMessages.role,
        text: assistantMessages.text,
        brief: sql<string>`${anchor.creatorAction}->>'brief'`,
      })
      .from(assistantMessages)
      .innerJoin(
        anchor,
        and(
          eq(anchor.threadId, assistantMessages.threadId),
          eq(anchor.tenantId, assistantMessages.tenantId),
        ),
      )
      .innerJoin(
        assistantThreads,
        and(
          eq(assistantThreads.id, anchor.threadId),
          eq(assistantThreads.tenantId, anchor.tenantId),
        ),
      )
      .where(
        and(
          this.owner(actor, threadId),
          eq(anchor.id, messageId),
          eq(anchor.role, ASSISTANT_MESSAGE_ROLES.ASSISTANT),
          eq(anchor.status, ASSISTANT_MESSAGE_STATUSES.COMPLETE),
          sql`${anchor.creatorAction}->>'domain' = ${domain}`,
          eq(assistantMessages.status, ASSISTANT_MESSAGE_STATUSES.COMPLETE),
          // User messages sort before assistant messages at equal timestamps.
          sql`(${assistantMessages.createdAt} < ${anchor.createdAt} OR
          (${assistantMessages.createdAt} = ${anchor.createdAt} AND
          (${assistantMessages.role} = ${ASSISTANT_MESSAGE_ROLES.USER} OR ${assistantMessages.id} <= ${anchor.id})))`,
        ),
      )
      .orderBy(...getAssistantMessageOrder("desc"))
      .limit(ASSISTANT_CREATOR_HANDOFF_MESSAGE_LIMIT);
    if (!rows.length) throw new NotFoundException("common.toast.notFound");
    return {
      brief: rows[0].brief,
      history: rows.reverse().map(({ role, text }) => ({ role, text })),
    };
  }

  async markCreatorOpened(
    actor: CurrentUserType,
    threadId: string,
    messageId: string,
    domain: AssistantCreatorDomain,
  ) {
    await this.db
      .update(assistantMessages)
      .set({
        creatorAction: sql`jsonb_set(${assistantMessages.creatorAction}, '{opened}', 'true'::jsonb)`,
      })
      .where(
        and(
          eq(assistantMessages.id, messageId),
          eq(assistantMessages.threadId, threadId),
          eq(assistantMessages.tenantId, actor.tenantId),
          eq(assistantMessages.role, ASSISTANT_MESSAGE_ROLES.ASSISTANT),
          eq(assistantMessages.status, ASSISTANT_MESSAGE_STATUSES.COMPLETE),
          sql`${assistantMessages.creatorAction}->>'domain' = ${domain}`,
          sql`${assistantMessages.creatorAction}->>'opened' IS DISTINCT FROM 'true'`,
          inArray(
            assistantMessages.threadId,
            this.db
              .select({ id: assistantThreads.id })
              .from(assistantThreads)
              .where(this.owner(actor, threadId)),
          ),
        ),
      );
  }

  async createSend(
    user: CurrentUserType,
    threadId: string,
    input: { clientMessageId: string; text: string; language: SupportedLanguages },
    origin: string,
  ): Promise<AssistantSendOutcome> {
    return this.tenantDbRunnerService.transaction(async () => {
      const [thread] = await this.db
        .select()
        .from(assistantThreads)
        .where(this.owner(user, threadId))
        .for("update");
      if (!thread) throw new NotFoundException("common.toast.notFound");
      const [existing] = await this.db
        .select()
        .from(assistantMessages)
        .where(
          and(
            eq(assistantMessages.tenantId, user.tenantId),
            eq(assistantMessages.threadId, threadId),
            eq(assistantMessages.clientMessageId, input.clientMessageId),
          ),
        )
        .limit(1);
      if (existing) {
        const [run] = await this.db
          .select()
          .from(assistantRuns)
          .where(
            and(
              eq(assistantRuns.tenantId, user.tenantId),
              eq(assistantRuns.userMessageId, existing.id),
              eq(assistantRuns.userId, user.userId),
            ),
          )
          .limit(1);
        if (!run || existing.text !== input.text.trim() || run.language !== input.language)
          throw new ConflictException("assistant.errors.messageConflict");
        const [assistantMessage] = await this.db
          .select()
          .from(assistantMessages)
          .where(
            and(
              eq(assistantMessages.tenantId, user.tenantId),
              eq(assistantMessages.id, run.assistantMessageId),
            ),
          )
          .limit(1);
        return { userMessage: existing, assistantMessage, run, created: false };
      }
      if (thread.archived) throw new ConflictException("assistant.archivedNotice");
      const [active] = await this.db
        .select({ id: assistantRuns.id })
        .from(assistantRuns)
        .where(
          and(
            eq(assistantRuns.tenantId, user.tenantId),
            eq(assistantRuns.threadId, threadId),
            inArray(assistantRuns.status, [
              ASSISTANT_RUN_STATUSES.PENDING,
              ASSISTANT_RUN_STATUSES.RUNNING,
            ]),
          ),
        )
        .limit(1);
      if (active) throw new ConflictException("assistant.errors.responseInProgress");
      const now = Date.now();
      const [userMessage] = await this.db
        .insert(assistantMessages)
        .values({
          tenantId: user.tenantId,
          threadId,
          role: ASSISTANT_MESSAGE_ROLES.USER,
          text: input.text.trim(),
          clientMessageId: input.clientMessageId,
          createdAt: new Date(now).toISOString(),
        })
        .returning();
      const [assistantMessage] = await this.db
        .insert(assistantMessages)
        .values({
          tenantId: user.tenantId,
          threadId,
          role: ASSISTANT_MESSAGE_ROLES.ASSISTANT,
          status: ASSISTANT_MESSAGE_STATUSES.PENDING,
          createdAt: new Date(now + 1).toISOString(),
        })
        .returning();
      const [run] = await this.db
        .insert(assistantRuns)
        .values({
          id: randomUUID(),
          tenantId: user.tenantId,
          threadId,
          userId: user.userId,
          userMessageId: userMessage.id,
          assistantMessageId: assistantMessage.id,
          language: input.language,
          origin,
          activity: ASSISTANT_RUN_ACTIVITIES.STARTING,
        })
        .returning();
      await this.db
        .update(assistantThreads)
        .set({
          title:
            thread.title === "New conversation" ? input.text.trim().slice(0, 100) : thread.title,
          language: input.language,
          updatedAt: new Date(now).toISOString(),
        })
        .where(this.owner(user, threadId));
      return { userMessage, assistantMessage, run, created: true };
    });
  }

  async getRun({ tenantId, runId }: AssistantRunIdentity) {
    return this.tenantDbRunnerService.runWithTenant(tenantId, async () => {
      const [run] = await this.db
        .select()
        .from(assistantRuns)
        .where(and(eq(assistantRuns.tenantId, tenantId), eq(assistantRuns.id, runId)))
        .limit(1);
      if (!run) throw new NotFoundException("common.toast.notFound");
      return run;
    });
  }

  async getHistory(input: AssistantRunIdentity) {
    return this.tenantDbRunnerService.runWithTenant(input.tenantId, async () => {
      const run = await this.getRun(input);
      const messages = await this.db
        .select()
        .from(assistantMessages)
        .where(
          and(
            eq(assistantMessages.tenantId, input.tenantId),
            eq(assistantMessages.threadId, run.threadId),
            inArray(assistantMessages.status, [ASSISTANT_MESSAGE_STATUSES.COMPLETE]),
          ),
        )
        .orderBy(...getAssistantMessageOrder("desc"))
        .limit(100);
      return messages.reverse();
    });
  }

  async bindWorkflow(input: AssistantRunIdentity, workflowRunId: string) {
    return this.tenantDbRunnerService.runWithTenant(input.tenantId, () =>
      this.db
        .update(assistantRuns)
        .set({ workflowRunId, updatedAt: new Date().toISOString() })
        .where(
          and(
            eq(assistantRuns.tenantId, input.tenantId),
            eq(assistantRuns.id, input.runId),
            sql`${assistantRuns.workflowRunId} IS NULL`,
          ),
        ),
    );
  }

  async updateRun(
    input: AssistantRunIdentity,
    update: AssistantRunUpdate,
  ): Promise<AssistantRunCheckpoint> {
    return this.tenantDbRunnerService.runWithTenantTransaction(input.tenantId, async () => {
      const [run] = await this.db
        .select()
        .from(assistantRuns)
        .where(and(eq(assistantRuns.tenantId, input.tenantId), eq(assistantRuns.id, input.runId)))
        .for("update");
      if (!run) throw new NotFoundException("common.toast.notFound");
      if (
        run.status !== ASSISTANT_RUN_STATUSES.PENDING &&
        run.status !== ASSISTANT_RUN_STATUSES.RUNNING
      )
        return { run, message: undefined };
      const now = new Date(Math.max(Date.now(), Date.parse(run.updatedAt) + 1)).toISOString();
      const sources = update.sources
        ? [
            ...new Map(
              [...run.sources, ...update.sources].map((source) => [source.url, source]),
            ).values(),
          ].slice(0, 100)
        : undefined;
      const [updated] = await this.db
        .update(assistantRuns)
        .set({
          status: update.status,
          activity:
            update.status &&
            (update.status === ASSISTANT_RUN_STATUSES.COMPLETED ||
              update.status === ASSISTANT_RUN_STATUSES.FAILED ||
              update.status === ASSISTANT_RUN_STATUSES.CANCELLED)
              ? null
              : update.activity,
          sources,
          errorCode: update.errorCode,
          capabilitySnapshot: update.capabilitySnapshot,
          successfulToolCalls: update.recordTool ? run.successfulToolCalls + 1 : undefined,
          readableToolCalls: update.recordTool?.readable ? run.readableToolCalls + 1 : undefined,
          updatedAt: now,
        })
        .where(and(eq(assistantRuns.tenantId, input.tenantId), eq(assistantRuns.id, input.runId)))
        .returning();
      const messageStatus =
        update.status === ASSISTANT_RUN_STATUSES.COMPLETED
          ? ASSISTANT_MESSAGE_STATUSES.COMPLETE
          : update.status;
      const [message] = await this.db
        .update(assistantMessages)
        .set({
          status: messageStatus,
          text: update.text,
          sources: update.messageSources,
          creatorAction: update.creatorAction
            ? sql`${JSON.stringify(update.creatorAction)}::text::jsonb`
            : undefined,
          updatedAt: now,
        })
        .where(
          and(
            eq(assistantMessages.tenantId, input.tenantId),
            eq(assistantMessages.threadId, run.threadId),
            eq(assistantMessages.id, run.assistantMessageId),
          ),
        )
        .returning();
      await this.db
        .update(assistantThreads)
        .set({ updatedAt: now })
        .where(
          and(
            eq(assistantThreads.tenantId, input.tenantId),
            eq(assistantThreads.userId, run.userId),
            eq(assistantThreads.id, run.threadId),
          ),
        );
      return { run: updated, message };
    });
  }

  async boundActiveRuns(tenantId: string, after?: AssistantRunCursor) {
    return this.tenantDbRunnerService.runWithTenant(tenantId, () =>
      this.db
        .select({
          id: assistantRuns.id,
          createdAt: assistantRuns.createdAt,
          workflowRunId: assistantRuns.workflowRunId,
        })
        .from(assistantRuns)
        .where(
          and(
            eq(assistantRuns.tenantId, tenantId),
            inArray(assistantRuns.status, [
              ASSISTANT_RUN_STATUSES.PENDING,
              ASSISTANT_RUN_STATUSES.RUNNING,
            ]),
            isNotNull(assistantRuns.workflowRunId),
            sql`${assistantRuns.updatedAt} < CURRENT_TIMESTAMP - interval '15 seconds'`,
            after
              ? or(
                  gt(assistantRuns.createdAt, after.createdAt),
                  and(eq(assistantRuns.createdAt, after.createdAt), gt(assistantRuns.id, after.id)),
                )
              : undefined,
          ),
        )
        .orderBy(asc(assistantRuns.createdAt), asc(assistantRuns.id))
        .limit(20),
    );
  }

  async pendingRuns(tenantId: string) {
    return this.tenantDbRunnerService.runWithTenant(tenantId, () =>
      this.db
        .select()
        .from(assistantRuns)
        .where(
          and(
            eq(assistantRuns.tenantId, tenantId),
            eq(assistantRuns.status, ASSISTANT_RUN_STATUSES.PENDING),
            sql`${assistantRuns.workflowRunId} IS NULL`,
            sql`${assistantRuns.createdAt} < CURRENT_TIMESTAMP - interval '15 seconds'`,
          ),
        )
        .orderBy(asc(assistantRuns.createdAt))
        .limit(20),
    );
  }
}
