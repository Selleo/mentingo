import { createHmac, timingSafeEqual } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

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

import { AiPersonReferencesService } from "src/ai/person-references/ai-person-references.service";
import { messagePresenter } from "src/ai/person-references/message-presenter";
import { AssistantRepository } from "src/assistant/assistant.repository";
import { assistantHandoffHistorySchema } from "src/assistant/schemas/assistant.schema";
import { CompetenciesService } from "src/competencies/competencies.service";
import { courseAuthoringExportHash } from "src/luma/course-authoring-export-hash";
import { LumaService } from "src/luma/luma.service";
import { PermissionsService } from "src/permissions/permissions.service";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { AutomationCreatorService } from "./automation-creator.service";
import { CompetenciesCreatorService } from "./competencies-creator.service";
import { mapCreatorPersonFields } from "./live-creator-person-fields";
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
  for (const item of selected) {
    if (domain !== "competencies" || item.kind !== "competency") continue;
    const baseline = initial.find(
      (original) => original.kind === item.kind && original.id === item.id,
    );
    // The Competencies service checks the revision of records that were not in the draft at first.
    if (baseline && (item.baseRevision ?? 0) !== (baseline.baseRevision ?? 0))
      throw new BadRequestException("creator.invalidItems");
  }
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
    private readonly personReferences: AiPersonReferencesService,
    private readonly permissions: PermissionsService,
  ) {}

  private async authorize(domain: CreatorDomain, actor: CurrentUserType) {
    if (domain === "automations" && hasPermission(actor.permissions, PERMISSIONS.AUTOMATION_MANAGE))
      return;
    if (
      domain === "competencies" &&
      hasPermission(actor.permissions, PERMISSIONS.COMPETENCIES_USE) &&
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
    const present = await messagePresenter(
      snapshot.turns.map((turn) => turn.text),
      () => this.personReferences.list(actor, snapshot.domain, snapshot.sessionId),
    );
    const baselineItems = new Map(
      sourceItems(
        baseline.projectedItems ??
          (await this.historicalPeople(
            baseline.items ?? [],
            actor,
            snapshot.domain,
            snapshot.sessionId,
          )),
      ).map((item) => [item.id, item]),
    );
    return {
      ...snapshot,
      turns: snapshot.turns.map(({ kind, ...turn }) => present({ ...turn, ...(kind && { kind }) })),
      changedItemIds: snapshot.items
        .filter((item) => {
          const original = baselineItems.get(item.id);
          return (
            !original ||
            item.operation === "delete" ||
            !isDeepStrictEqual(item.value, original.value)
          );
        })
        .map((item) => item.id),
      items: snapshot.items.map((item) => ({
        ...item,
        baseRevision: item.baseRevision ?? undefined,
      })),
      handoffHistory,
    };
  }

  async history(domain: CreatorDomain, actor: CurrentUserType, search: string, offset: number) {
    await this.authorize(domain, actor);
    return this.repository.history(
      domain,
      actor,
      search.trim(),
      offset,
      await this.assistant.isAccountActive(actor),
    );
  }

  async get(domain: CreatorDomain, id: string, actor: CurrentUserType) {
    const session = await this.access(domain, id, actor);
    const snapshot = await this.withHistory(session.baseline, actor, (client) =>
      client.get(id, actor.userId),
    );
    return { ...snapshot, applied: await this.repository.isApplied(id, actor.tenantId) };
  }

  private async historicalPeople(
    value: unknown,
    actor: CurrentUserType,
    domain: CreatorDomain,
    id: string,
  ) {
    let stored: ReturnType<AiPersonReferencesService["storedReferences"]> | undefined;
    return mapCreatorPersonFields(value, async (identity) => {
      if (identity.startsWith("@")) return identity;
      stored ??= this.personReferences.storedReferences(actor, domain, id);
      return (await stored).get(identity) ?? "[unavailable person]";
    });
  }

  private async encodePeople(
    value: unknown,
    actor: CurrentUserType,
    domain: CreatorDomain,
    sessionId: string,
  ) {
    const values = new Map<string, Promise<string>>();
    return mapCreatorPersonFields(value, (id) => {
      const known = values.get(id);
      if (known) return known;
      const projected = id.startsWith("@")
        ? this.personReferences.resolve(actor, domain, sessionId, id).then(() => id)
        : this.personReferences.bind(actor, domain, sessionId, id).then((binding) => binding.ref);
      values.set(id, projected);
      return projected;
    });
  }

  private async modelContext(
    context: Record<string, unknown>,
    actor: CurrentUserType,
    domain: CreatorDomain,
    id: string,
  ) {
    // Historical Core baselines may predate the scoped picker and contain directory candidates.
    const { users: _users, verifierCandidates: _people, ...safe } = context;
    if (safe.competencies)
      safe.competencies = await this.historicalPeople(safe.competencies, actor, domain, id);
    if (safe.valueSchemas)
      safe.valueSchemas = await this.encodePeople(safe.valueSchemas, actor, domain, id);
    const personRefs = (await this.personReferences.list(actor, domain, id)).map((row) => row.ref);
    return { ...safe, personRefs };
  }

  async open(domain: CreatorDomain, input: CreatorOpen, actor: CurrentUserType) {
    await this.authorize(domain, actor);
    if (Boolean(input.threadId) !== Boolean(input.messageId))
      throw new BadRequestException("creator.invalidRequest");
    const history =
      input.threadId && input.messageId
        ? (await this.assistant.readCreatorHandoff(actor, input.threadId, input.messageId, domain))
            .history
        : [];
    const creator = domain === "competencies" ? this.competencies : this.automations;
    const { context, items } = await creator.context(actor, input.language, input.targetId);
    const { opened, replay } = await this.transactions.transaction(async () => {
      const opened = await this.repository.open(domain, input, actor, {
        context: { ...context, history },
        items,
        brief: input.brief,
      });
      if (opened.baseline.projectedItems !== undefined) return { opened, replay: true };
      await this.personReferences.adopt(actor, domain, opened.id, input.personScopeId);
      if (input.threadId)
        await this.personReferences.inherit(
          actor,
          domain,
          opened.id,
          input.threadId,
          history.map((turn) => turn.text).join("\n"),
        );
      await this.personReferences.validateText(actor, domain, opened.id, input.brief);
      const projectedItems = sourceItems(
        await this.encodePeople(opened.baseline.items, actor, domain, opened.id),
      );
      await this.repository.storeProjectedItems(opened.id, actor, projectedItems);
      opened.baseline.projectedItems = projectedItems;
      return { opened, replay: false };
    });
    if (replay) {
      try {
        const existing = await this.get(domain, opened.id, actor);
        if (input.threadId && input.messageId)
          await this.assistant.markCreatorOpened(actor, input.threadId, input.messageId, domain);
        return existing;
      } catch (error) {
        // The first attempt may have committed in Core before it reached Luma.
        if (!(error instanceof NotFoundException)) throw error;
      }
    }
    const modelItems = sourceItems(opened.baseline.projectedItems);
    const modelContext = await this.modelContext(
      opened.baseline.context as Record<string, unknown>,
      actor,
      domain,
      opened.id,
    );
    const snapshot = await this.withHistory(opened.baseline, actor, (client) =>
      client.open({
        sessionId: opened.id,
        actorId: actor.userId,
        domain,
        language: opened.language,
        brief: String(opened.baseline.brief),
        context: modelContext,
        items: modelItems,
      }),
    );
    if (input.threadId && input.messageId) {
      await this.assistant.markCreatorOpened(actor, input.threadId, input.messageId, domain);
    }
    return snapshot;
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

  // Keep a command from reaching Luma between the frozen snapshot and the Core receipt.
  private async withSessionLock<T>(id: string, operation: () => Promise<T>) {
    return this.transactions.transactionWithHandle(async (transaction) => {
      await transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${id},0))`);
      return operation();
    });
  }

  private async mutateDraft<T>(id: string, actor: CurrentUserType, operation: () => Promise<T>) {
    return this.withSessionLock(id, async () => {
      if (await this.repository.isApplied(id, actor.tenantId))
        throw new ConflictException("creator.applicationConflict");
      return operation();
    });
  }

  async changeSources<T>(
    domain: CreatorDomain,
    id: string,
    actor: CurrentUserType,
    request: (client: LumaCreatorsClient) => Promise<T>,
  ) {
    await this.access(domain, id, actor);
    return this.mutateDraft(id, actor, () => this.transport(request));
  }

  async command(domain: CreatorDomain, id: string, actor: CurrentUserType, input: CreatorCommand) {
    const session = await this.access(domain, id, actor);
    return this.mutateDraft(id, actor, async () => {
      if (input.type === "stop") {
        const { commandId, expectedRevision, type } = input;
        return this.withHistory(session.baseline, actor, (client) =>
          client.command(id, { actorId: actor.userId, commandId, expectedRevision, type }),
        );
      }
      const { personScopeId, ...command } = input;
      await this.personReferences.adopt(actor, domain, id, personScopeId);
      await this.personReferences.validateText(
        actor,
        domain,
        id,
        [input.text, input.research?.query, ...(input.research?.urls ?? [])]
          .filter(Boolean)
          .join(" "),
      );
      if (input.type === "edit") {
        const original = sourceItems(session.baseline.items);
        const removed = new Set(input.removeIds ?? []);
        const deleted = original.filter((item) => removed.has(item.id));
        for (const item of deleted) removed.delete(item.id);
        const draftItems = sourceItems(
          await this.encodePeople(
            [...(input.items ?? []), ...deleted.map((item) => ({ ...item, operation: "delete" }))],
            actor,
            domain,
            id,
          ),
        );
        const personRefs = (await this.personReferences.list(actor, domain, id)).map(
          (row) => row.ref,
        );
        const result = await this.withHistory(session.baseline, actor, (client) =>
          client.command(id, {
            ...command,
            context: { personRefs },
            actorId: actor.userId,
            items: draftItems,
            removeIds: [...removed],
          }),
        );
        await this.repository.markActivity(
          id,
          actor,
          result.turns.find((turn) => turn.role === "user")?.text ?? "",
        );
        return result;
      }
      const language = this.language(session.language);
      const originalContext = session.baseline.context as Record<string, unknown>;
      const creator = domain === "competencies" ? this.competencies : this.automations;
      const { context } = await creator.context(actor, language, session.targetId ?? undefined);
      const projectedContext = await this.modelContext(context, actor, domain, id);
      const result = await this.withHistory(session.baseline, actor, (client) =>
        client.command(id, {
          ...command,
          actorId: actor.userId,
          context: { ...projectedContext, history: originalContext.history },
        }),
      );
      await this.repository.markActivity(
        id,
        actor,
        result.turns.find((turn) => turn.role === "user")?.text ?? input.text ?? "",
      );
      return result;
    });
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
    currentUser: CurrentUserType,
    selection: CreatorSelection,
    input?: CreatorApply,
  ) {
    const grants = await this.permissions.getUserAccess(currentUser.userId);
    const actor = {
      ...currentUser,
      permissions: currentUser.permissions.filter((permission) =>
        grants.permissions.includes(permission),
      ),
      roleSlugs: currentUser.roleSlugs.filter((role) => grants.roleSlugs.includes(role)),
    };
    if (!(await this.assistant.isAccountActive(actor)))
      throw new ForbiddenException("common.toast.noAccess");
    const session = await this.access(domain, id, actor);
    const reviewSelection = async () => {
      const requestHash = courseAuthoringExportHash({
        id,
        domain,
        selection,
        input: input ?? null,
      });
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
      const projectedInitial = sourceItems(
        session.baseline.projectedItems ??
          (await this.historicalPeople(initial, actor, domain, id)),
      );
      const selected = selectedItems(
        sourceItems(snapshot.items),
        selection,
        projectedInitial,
        domain,
      );
      const items = sourceItems(
        await mapCreatorPersonFields(selected, (ref) =>
          this.personReferences.resolve(actor, domain, id, ref),
        ),
      );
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
    };
    return input ? this.withSessionLock(id, reviewSelection) : reviewSelection();
  }
}
