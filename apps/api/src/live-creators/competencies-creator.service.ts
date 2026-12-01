import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Value } from "@sinclair/typebox/value";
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

  async context(
    actor: CurrentUserType,
    language: SupportedLanguages,
    targetId?: string,
    references: string[] = [],
  ) {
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
    const options = await this.competenciesService.getDefinitionOptions(actor, language);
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
    const existing = catalog.competencies.find((row) => row.id === targetId);
    const selected = new Set(
      existing?.levels.flatMap((level) =>
        level.conditions.flatMap((condition) => condition.verifierIds ?? []),
      ),
    );
    // Share only the options already selected or named in the material supplied by this author.
    const normalize = (text: string) => text.normalize("NFKC").toLocaleLowerCase(language).trim();
    const text = normalize(references.join("\n"));
    const verifierCandidates = options.people.filter(
      (person) =>
        selected.has(person.id) ||
        text.includes(person.id) ||
        (person.name.trim() && text.includes(normalize(person.name))),
    );
    return {
      context: {
        ...catalog,
        courses: options.courses,
        verifierCandidates,
        valueSchemas: competencyCreatorValueSchemas,
      },
      items,
    };
  }

  async preview(actor: CurrentUserType, items: CreatorItem[], language: SupportedLanguages) {
    const identity = await this.authorize(actor, language);
    const operations = configurationOperations(items);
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
    const operations = configurationOperations(items);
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
