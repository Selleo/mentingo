import { createHmac, timingSafeEqual } from "node:crypto";

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  hasPermission,
  PERMISSIONS,
  SUPPORTED_LANGUAGES,
  type SupportedLanguages,
} from "@repo/shared";
import { Value } from "@sinclair/typebox/value";
import { isAxiosError } from "axios";
import { sql } from "drizzle-orm";

import { AssistantRepository } from "src/assistant/assistant.repository";
import { assistantHandoffHistorySchema } from "src/assistant/schemas/assistant.schema";
import { CompetenciesService } from "src/competencies/competencies.service";
import { courseAuthoringExportHash } from "src/luma/course-authoring-export-hash";
import { LumaService } from "src/luma/luma.service";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { AutomationCreatorService } from "./automation-creator.service";
import { CompetenciesCreatorService } from "./competencies-creator.service";
import { LiveCreatorsRepository } from "./live-creators.repository";
import {
  itemSchema,
  type CreatorReadSnapshot,
  type CreatorApply,
  type CreatorCommand,
  type CreatorDomain,
  type CreatorItem,
  type CreatorOpen,
  type CreatorSelection,
} from "./live-creators.schema";

import type { LumaCreatorsClient } from "@mentingo/luma-sdk";
import type { CurrentUserType } from "src/common/types/current-user.type";

function sourceItems(value: unknown): CreatorItem[] {
  if (!Array.isArray(value) || !value.every((item) => Value.Check(itemSchema, item)))
    throw new BadRequestException("creator.invalidItems");
  return value;
}

export function selectedItems(
  items: CreatorItem[],
  selection: CreatorSelection,
  initial: CreatorItem[],
  domain: CreatorDomain,
) {
  const validKinds: ReadonlySet<CreatorItem["kind"]> =
    domain === "automations"
      ? new Set(["automation", "step", "emailTemplate"])
      : new Set(["category", "competency", "profile", "settings"]);
  if (items.some((item) => !validKinds.has(item.kind)))
    throw new BadRequestException("creator.invalidItems");
  const chosen = new Set(selection.operationIds ?? items.map((item) => item.id));
  const selected = items.filter((item) => chosen.has(item.id));
  if (selected.length !== chosen.size || !chosen.size)
    throw new BadRequestException("creator.invalidSelection");
  const available = new Set(initial.map((item) => item.id));
  for (const item of selected) {
    if (item.operation === "delete") available.delete(item.id);
    else available.add(item.id);
  }
  if (
    selected.some(
      (item) => item.operation !== "delete" && item.dependencies?.some((id) => !available.has(id)),
    )
  )
    throw new BadRequestException("creator.missingDependency");
  if (domain !== "automations" || selection.operationIds === undefined) return selected;
  return [...selected, ...initial.filter((item) => !chosen.has(item.id))];
}

@Injectable()
export class LiveCreatorsService {
  constructor(
    private readonly config: ConfigService,
    private readonly repository: LiveCreatorsRepository,
    private readonly luma: LumaService,
    private readonly competencies: CompetenciesCreatorService,
    private readonly competenciesService: CompetenciesService,
    private readonly automations: AutomationCreatorService,
    private readonly assistant: AssistantRepository,
    private readonly transactions: TenantDbRunnerService,
  ) {}

  private async authorize(domain: CreatorDomain, actor: CurrentUserType) {
    if (domain === "automations" && hasPermission(actor.permissions, PERMISSIONS.AUTOMATION_MANAGE))
      return;
    if (
      domain === "competencies" &&
      hasPermission(actor.permissions, PERMISSIONS.COMPETENCIES_MANAGE)
    ) {
      const configuration = await this.competenciesService.getConfiguration(actor);
      if (configuration.enabled && configuration.canManage) return;
    }
    throw new ForbiddenException("auth.error.missingPermission");
  }

  private async transport<T>(call: (client: LumaCreatorsClient) => Promise<T>) {
    const { creators } = await this.luma.getLumaClient();
    try {
      return await call(creators);
    } catch (error) {
      if (!isAxiosError(error)) throw error;
      switch (error.response?.status) {
        case 404:
          throw new NotFoundException("creator.sessionNotFound");
        case 403:
          throw new ForbiddenException("auth.error.missingPermission");
        case 409:
          throw new ConflictException("creator.sessionConflict");
        case 400:
        case 422:
          throw new UnprocessableEntityException("creator.invalidRequest");
        default:
          throw new ServiceUnavailableException("creator.unavailable");
      }
    }
  }

  async access(domain: CreatorDomain, id: string, actor: CurrentUserType) {
    await this.authorize(domain, actor);
    return this.repository.owned(id, domain, actor);
  }

  private async withHistory(
    baseline: Record<string, unknown>,
    actor: CurrentUserType,
    request: (client: LumaCreatorsClient) => ReturnType<LumaCreatorsClient["get"]>,
  ): Promise<CreatorReadSnapshot> {
    const context = baseline.context;
    const history =
      typeof context === "object" && context !== null && "history" in context
        ? context.history
        : [];
    const handoffHistory = Value.Check(assistantHandoffHistorySchema, history) ? history : [];
    if (handoffHistory.length && !(await this.assistant.isAccountActive(actor))) {
      throw new ForbiddenException("common.toast.noAccess");
    }
    const snapshot = await this.transport(request);
    return {
      ...snapshot,
      items: snapshot.items.map((item) => ({
        ...item,
        baseRevision: item.baseRevision ?? undefined,
      })),
      handoffHistory,
    };
  }

  async get(domain: CreatorDomain, id: string, actor: CurrentUserType) {
    const session = await this.access(domain, id, actor);
    return this.withHistory(session.baseline, actor, (client) => client.get(id, actor.userId));
  }

  async open(domain: CreatorDomain, input: CreatorOpen, actor: CurrentUserType) {
    await this.authorize(domain, actor);
    if (Boolean(input.threadId) !== Boolean(input.messageId))
      throw new BadRequestException("creator.invalidRequest");
    const history =
      input.threadId && input.messageId
        ? await this.assistant.historyThroughHandoff(actor, input.threadId, input.messageId, domain)
        : [];
    const creator = domain === "competencies" ? this.competencies : this.automations;
    const { context, items } = await creator.context(actor, input.language, input.targetId, [
      input.brief,
      ...history.map((turn) => turn.text),
    ]);
    const session = await this.repository.open(domain, input, actor, {
      context: { ...context, history },
      items,
      brief: input.brief,
    });
    return this.withHistory(session.baseline, actor, (client) =>
      client.open({
        sessionId: session.id,
        actorId: actor.userId,
        domain,
        language: session.language,
        brief: String(session.baseline.brief),
        context: session.baseline.context as Record<string, unknown>,
        items: sourceItems(session.baseline.items),
      }),
    );
  }

  async call<T>(
    domain: CreatorDomain,
    id: string,
    actor: CurrentUserType,
    request: (client: LumaCreatorsClient) => Promise<T>,
  ) {
    await this.access(domain, id, actor);
    return this.transport(request);
  }

  async command(domain: CreatorDomain, id: string, actor: CurrentUserType, input: CreatorCommand) {
    const session = await this.access(domain, id, actor);
    if (input.type === "stop") {
      const { commandId, expectedRevision, type } = input;
      return this.withHistory(session.baseline, actor, (client) =>
        client.command(id, { actorId: actor.userId, commandId, expectedRevision, type }),
      );
    }
    if (input.type === "edit") {
      const original = sourceItems(session.baseline.items);
      const removed = new Set(input.removeIds ?? []);
      const deleted = original.filter((item) => removed.has(item.id));
      for (const item of deleted) removed.delete(item.id);
      return this.withHistory(session.baseline, actor, (client) =>
        client.command(id, {
          ...input,
          actorId: actor.userId,
          items: [
            ...(input.items ?? []),
            ...deleted.map((item) => ({ ...item, operation: "delete" as const })),
          ],
          removeIds: [...removed],
        }),
      );
    }
    const language = this.language(session.language);
    const originalContext = session.baseline.context as Record<string, unknown>;
    const history = Array.isArray(originalContext.history)
      ? originalContext.history.flatMap((turn) =>
          typeof turn?.text === "string" ? [turn.text] : [],
        )
      : [];
    const creator = domain === "competencies" ? this.competencies : this.automations;
    const { context } = await creator.context(actor, language, session.targetId ?? undefined, [
      String(session.baseline.brief),
      ...history,
      input.text ?? "",
    ]);
    return this.withHistory(session.baseline, actor, (client) =>
      client.command(id, {
        ...input,
        actorId: actor.userId,
        context: { ...context, history: originalContext.history },
      }),
    );
  }

  private language(value: string): SupportedLanguages {
    const language = Object.values(SUPPORTED_LANGUAGES).find((entry) => entry === value);
    if (!language) throw new BadRequestException("creator.invalidLanguage");
    return language;
  }

  private signPreview(token: string, sessionId: string, selection: CreatorSelection) {
    return createHmac("sha256", this.config.getOrThrow<string>("jwt.secret"))
      .update(courseAuthoringExportHash({ token, sessionId, selection }))
      .digest("hex");
  }

  private verifiedPreview(token: string, sessionId: string, selection: CreatorSelection) {
    const split = token.lastIndexOf(".");
    if (split < 1) throw new ConflictException("creator.previewChanged");
    const inner = token.slice(0, split);
    const signature = Buffer.from(token.slice(split + 1));
    const expected = Buffer.from(this.signPreview(inner, sessionId, selection));
    if (signature.length !== expected.length || !timingSafeEqual(signature, expected))
      throw new ConflictException("creator.previewChanged");
    return inner;
  }

  async review(
    domain: CreatorDomain,
    id: string,
    actor: CurrentUserType,
    selection: CreatorSelection,
    input?: CreatorApply,
  ) {
    const session = await this.access(domain, id, actor);
    const requestHash = courseAuthoringExportHash({ id, domain, selection, input: input ?? null });
    if (input) {
      const receipt = await this.repository.receipt(input.applicationId, id, requestHash);
      if (receipt) return receipt;
    }
    const snapshot = await this.transport((client) =>
      input
        ? client.command(id, {
            type: "freeze",
            commandId: input.applicationId,
            expectedRevision: input.expectedRevision,
            actorId: actor.userId,
          })
        : client.get(id, actor.userId),
    );
    if (snapshot.revision !== selection.expectedRevision || snapshot.status === "generating")
      throw new ConflictException("creator.previewChanged");
    const initial = sourceItems(session.baseline.items);
    const items = selectedItems(sourceItems(snapshot.items), selection, initial, domain);
    const language = this.language(session.language);
    const target = session.targetId ?? undefined;
    const context = session.baseline.context as Record<string, unknown>;
    const originals = (context.originals ?? {}) as Record<string, unknown>;
    if (!input) {
      const result =
        domain === "competencies"
          ? await this.competencies.preview(actor, items, language)
          : await this.automations.preview(actor, items, initial, originals, language, target);
      return {
        ...result,
        previewToken:
          result.previewToken + "." + this.signPreview(result.previewToken, id, selection),
      };
    }
    const previewToken = this.verifiedPreview(input.previewToken, id, selection);
    return this.transactions.transactionWithHandle(async (transaction) => {
      // Serialize concurrent approvals for this session, including different application IDs.
      await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${id},0))`);
      const receipt = await this.repository.receipt(input.applicationId, id, requestHash);
      if (receipt) return receipt;
      if (domain === "competencies") {
        // The plugin can replay its own receipt after a lost response or Core rollback.
        const result = await this.competencies.apply(actor, items, language, {
          ...input,
          previewToken,
        });
        await this.repository.record(input.applicationId, id, requestHash, actor.tenantId);
        return result;
      }
      const targetId = await this.automations.apply(
        actor,
        items,
        initial,
        originals,
        language,
        previewToken,
        input.confirmedSharedTemplateIds ?? [],
        target,
      );
      await this.repository.record(input.applicationId, id, requestHash, actor.tenantId, targetId);
      return { applicationId: input.applicationId, status: "applied" as const, targetId };
    });
  }
}
