import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Value } from "@sinclair/typebox/value";
import { chunk } from "lodash";
import { match } from "ts-pattern";

import { CompetenciesClientService } from "src/competencies/competencies-client.service";
import { COMPETENCIES_COMMAND_OPERATIONS } from "src/competencies/competencies.constants";
import { CompetenciesService } from "src/competencies/competencies.service";
import {
  competenciesCommandSchema,
  competencyCreatorValueSchemas,
  COMPETENCIES_MAX_PAGE_SIZE,
} from "src/competencies/schemas/competencies.schema";

import type { CreatorApply, CreatorItem } from "./live-creators.schema";
import type {
  ActorContext,
  CompetencyCatalogItem,
  ConfigurationCommand,
  ConfigurationOperation,
  CompetencyPage,
} from "@mentingo/competencies-sdk";
import type { SupportedLanguages } from "@repo/shared";
import type { CurrentUserType } from "src/common/types/current-user.type";

const invalidOperation = (operationId: string) =>
  new BadRequestException({ message: "competencies.invalidRequest", operationId });

function operationFor(item: CreatorItem): ConfigurationOperation {
  const update =
    item.baseRevision === undefined || item.baseRevision === 0
      ? {}
      : { id: item.id, revision: item.baseRevision };
  const ops = COMPETENCIES_COMMAND_OPERATIONS;
  const deleting = item.operation === "delete";
  if (deleting && !update.revision) throw invalidOperation(item.id);
  const proposed: unknown = match(item.kind)
    .with("category", () =>
      deleting
        ? { operation: ops.DELETE_CATEGORY, ...update }
        : { operation: ops.SAVE_CATEGORY, name: item.value.name, ...update },
    )
    .with("competency", () =>
      deleting
        ? { operation: ops.DELETE_COMPETENCY, ...update }
        : { operation: ops.SAVE_COMPETENCY, value: item.value, ...update },
    )
    .with("profile", () =>
      deleting
        ? { operation: ops.DELETE_TRACK, ...update }
        : { operation: ops.SAVE_TRACK, value: item.value, ...update },
    )
    .with("settings", () => {
      if (deleting) throw invalidOperation(item.id);
      return { operation: ops.SETTINGS, warningDays: item.value.warningDays };
    })
    .otherwise(() => {
      throw invalidOperation(item.id);
    });
  if (!Value.Check(competenciesCommandSchema, proposed)) throw invalidOperation(item.id);
  // Only the catalog operations above can reach the plugin batch endpoint.
  return { operationId: item.id, command: proposed as ConfigurationCommand };
}

/** Emit dependencies first, including implicit references a manual editor can add. */
function configurationOperations(items: CreatorItem[]) {
  if (!items.length) throw new BadRequestException("competencies.invalidRequest");
  const byId = new Map(items.map((item) => [item.id, item]));
  if (byId.size !== items.length) throw new BadRequestException("competencies.invalidRequest");
  const visited = new Set<string>();
  const visiting = new Set<string>();
  const operations: ConfigurationOperation[] = [];
  function visit(item: CreatorItem) {
    if (visited.has(item.id)) return;
    if (visiting.has(item.id)) throw invalidOperation(item.id);
    visiting.add(item.id);
    const operation = operationFor(item);
    const dependencies = new Set(item.dependencies);
    if (operation.command.operation === "save_competency" && operation.command.value.categoryId)
      dependencies.add(operation.command.value.categoryId);
    if (operation.command.operation === "save_track")
      for (const requirement of operation.command.value.requirements)
        dependencies.add(requirement.competencyId);
    for (const id of dependencies) {
      const dependency = byId.get(id);
      if (dependency) visit(dependency);
      else if (item.dependencies?.includes(id)) throw invalidOperation(item.id);
    }
    visiting.delete(item.id);
    visited.add(item.id);
    operations.push(operation);
  }
  for (const item of items) visit(item);
  return operations;
}

/**
 * AI does not see who verifies the conditions of a saved competency, so a draft can leave them out.
 * Left out means unchanged; an empty list is a decision to remove them.
 */
function keepSavedVerifiers(
  operation: ConfigurationOperation,
  saved: Map<string, CompetencyCatalogItem>,
): ConfigurationOperation {
  const { command } = operation;
  if (command.operation !== "save_competency" || !command.id) return operation;
  const savedVerifiers = new Map(
    saved
      .get(command.id)
      ?.levels.flatMap((level) => level.conditions)
      .map((condition) => [condition.id, condition.verifierIds]),
  );
  const levels = command.value.levels.map((level) => ({
    ...level,
    conditions: level.conditions.map((condition) => {
      const verifierIds = savedVerifiers.get(condition.id);
      const isUnchanged = condition.verifierIds === undefined && condition.kind !== "course";
      return isUnchanged && verifierIds?.length ? { ...condition, verifierIds } : condition;
    }),
  }));
  return { ...operation, command: { ...command, value: { ...command.value, levels } } };
}

async function allPages<T>(load: (page: number) => Promise<CompetencyPage<T>>): Promise<T[]> {
  const first = await load(1);
  const records = [...first.data];
  const pages = Math.ceil(first.pagination.totalItems / first.pagination.perPage);
  for (let page = 2; page <= pages; page++) records.push(...(await load(page)).data);
  return records;
}

@Injectable()
export class CompetenciesCreatorService {
  constructor(
    private readonly competenciesService: CompetenciesService,
    private readonly competenciesClientService: CompetenciesClientService,
  ) {}

  async context(actor: CurrentUserType, language: SupportedLanguages, targetId?: string) {
    const identity = await this.authorize(actor, language);
    const catalog = await this.competenciesClientService.requestWithClient(async (client) => {
      const perPage = COMPETENCIES_MAX_PAGE_SIZE;
      const [categories, competencies, profiles, summary] = await Promise.all([
        allPages((page) => client.categories(identity, { page, perPage })),
        allPages((page) => client.catalog(identity, { page, perPage })),
        allPages((page) => client.tracks(identity, { page, perPage })),
        client.summary(identity),
      ]);
      return { categories, competencies, profiles, settings: { warningDays: summary.warningDays } };
    });
    const courses = await this.competenciesService.getDefinitionCourses(actor, language);
    const items: CreatorItem[] = [];
    if (targetId) {
      const category = catalog.categories.find((row) => row.id === targetId);
      const competency = catalog.competencies.find((row) => row.id === targetId);
      const profile = catalog.profiles.find((row) => row.id === targetId);
      if (category)
        items.push({
          id: category.id,
          kind: "category",
          baseRevision: category.revision,
          value: { name: category.name },
        });
      if (competency) {
        const { id, revision: baseRevision, name, description, categoryId, levels } = competency;
        items.push({
          id,
          kind: "competency",
          baseRevision,
          value: { name, description, categoryId, levels },
        });
      }
      if (profile) {
        const { id, revision: baseRevision, name, description, requirements } = profile;
        items.push({
          id,
          kind: "profile",
          baseRevision,
          value: { name, description, requirements },
        });
      }
      if (items.length !== 1) throw new NotFoundException("competencies.notFound");
    }
    return {
      context: {
        ...catalog,
        competencies: catalog.competencies.map((row) =>
          row.id === targetId
            ? row
            : {
                ...row,
                levels: row.levels.map((level) => ({
                  ...level,
                  conditions: level.conditions.map(
                    ({ verifierIds: _privateIds, ...condition }) => condition,
                  ),
                })),
              },
        ),
        courses,
        valueSchemas: competencyCreatorValueSchemas,
      },
      items,
    };
  }

  async preview(actor: CurrentUserType, items: CreatorItem[], language: SupportedLanguages) {
    const identity = await this.authorize(actor, language);
    const operations = await this.completeOperations(identity, items);
    await this.validateReferences(actor, operations, language);
    const { previewToken, impact } = await this.competenciesClientService.requestWithClient(
      (client) => client.previewConfiguration(identity, { operations }),
    );
    return {
      previewToken,
      impact: { ...impact },
      issues: [],
      deletions: impact.deletions.map((entry) => entry.operationId),
      verifierIds: impact.requiredVerifierIds,
    };
  }

  async apply(
    actor: CurrentUserType,
    items: CreatorItem[],
    language: SupportedLanguages,
    input: CreatorApply,
  ) {
    const identity = await this.authorize(actor, language);
    const operations = await this.completeOperations(identity, items);
    const { applicationId, previewToken, confirmedDeletionIds, confirmedVerifierIds } = input;
    const batch = {
      operations,
      applicationId,
      previewToken,
      confirmedDeletionIds,
      confirmedVerifierIds,
    };
    const previous = await this.competenciesClientService.requestWithClient((client) =>
      client.configurationReceipt(identity, batch),
    );
    if (!previous) {
      await this.validateReferences(actor, operations, language);
      await this.competenciesClientService.requestWithClient((client) =>
        client.applyConfiguration(identity, batch),
      );
    }
    return { applicationId, status: "applied" as const };
  }

  private async completeOperations(identity: ActorContext, items: CreatorItem[]) {
    const operations = configurationOperations(items);
    const ids = operations.flatMap(({ command }) =>
      command.operation === "save_competency" && command.id ? [command.id] : [],
    );
    if (!ids.length) return operations;
    const perPage = COMPETENCIES_MAX_PAGE_SIZE;
    const saved = await this.competenciesClientService.requestWithClient((client) =>
      Promise.all(
        chunk(ids, perPage).map((requested) =>
          client.catalog(identity, { page: 1, perPage, ids: requested }),
        ),
      ),
    );
    const savedById = new Map(saved.flatMap(({ data }) => data).map((row) => [row.id, row]));
    return operations.map((operation) => keepSavedVerifiers(operation, savedById));
  }

  private async validateReferences(
    actor: CurrentUserType,
    operations: ConfigurationOperation[],
    language: SupportedLanguages,
  ) {
    const definitions = operations.flatMap(({ command }) =>
      command.operation === "save_competency" ? [command] : [],
    );
    await this.competenciesService.validateConfigurationReferences(actor, language, definitions);
  }

  private async authorize(actor: CurrentUserType, language: SupportedLanguages) {
    const identity = await this.competenciesService.buildActorContext(actor, language);
    if (!identity.canManage) throw new ForbiddenException("auth.error.missingPermission");
    return identity;
  }
}
