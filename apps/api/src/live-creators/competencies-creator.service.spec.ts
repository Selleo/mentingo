import { randomUUID } from "node:crypto";

import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { FormatRegistry } from "@sinclair/typebox";
import { validate } from "uuid";

import { CompetenciesCreatorService } from "./competencies-creator.service";

import type { CreatorItem } from "./live-creators.schema";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { CompetenciesClientService } from "src/competencies/competencies-client.service";
import type { CompetenciesService } from "src/competencies/competencies.service";

const actor: CurrentUserType = {
  userId: randomUUID(),
  tenantId: randomUUID(),
  email: "author@example.test",
  roleSlugs: [],
  permissions: [],
};
const category: CreatorItem = {
  id: randomUUID(),
  kind: "category",
  value: { name: "Engineering" },
};
const competency: CreatorItem = {
  id: randomUUID(),
  kind: "competency",
  value: {
    name: "Review",
    description: "",
    categoryId: category.id,
    levels: [{ id: "beginner", name: "Beginner", conditions: [] }],
  },
};
const profile: CreatorItem = {
  id: randomUUID(),
  kind: "profile",
  value: {
    name: "Developer",
    description: "",
    requirements: [{ competencyId: competency.id, levelId: "beginner" }],
  },
};
const page = (data: unknown[], totalItems = data.length) => ({
  data,
  pagination: { totalItems, perPage: 1 },
});

describe("CompetenciesCreatorService", () => {
  beforeAll(() => FormatRegistry.Set("uuid", validate));
  const setup = () => {
    const native = {
      buildActorContext: jest.fn().mockResolvedValue({ canManage: true }),
      getDefinitionCourses: jest.fn().mockResolvedValue([]),
      getDefinitionOptions: jest.fn().mockResolvedValue({
        courses: [{ id: "available" }],
        people: [
          { id: "private", name: "Jan Kowalski" },
          { id: "other", name: "Anna Testowa" },
        ],
      }),
      validateConfigurationReferences: jest.fn(),
    };
    const sdk = {
      categories: jest
        .fn()
        .mockResolvedValueOnce(page([], 2))
        .mockResolvedValueOnce(page([{ id: category.id, revision: 6, ...category.value }], 2)),
      tracks: jest.fn().mockResolvedValue(page([])),
      catalog: jest.fn().mockResolvedValue(page([])),
      summary: jest.fn().mockResolvedValue({ warningDays: 15 }),
      previewConfiguration: jest.fn().mockResolvedValue({
        previewToken: "preview",
        impact: { requiredVerifierIds: [], deletions: [] },
      }),
      configurationReceipt: jest.fn().mockResolvedValue(null),
      applyConfiguration: jest
        .fn()
        .mockImplementation((_identity, input) => ({ applicationId: input.applicationId })),
    };
    const client = { requestWithClient: jest.fn(async (callback) => callback(sdk)) };
    const service = new CompetenciesCreatorService(
      native as unknown as CompetenciesService,
      client as unknown as CompetenciesClientService,
    );
    return { service, native, sdk };
  };
  it("hydrates a targeted record across pages and excludes the people list from model context", async () => {
    const { service, sdk } = setup();
    const snapshot = await service.context(actor, "en", category.id);
    expect(snapshot.items).toEqual([{ ...category, baseRevision: 6 }]);
    expect(snapshot.context).not.toHaveProperty("people");
    expect(snapshot.context).not.toHaveProperty("verifierCandidates");
    expect(sdk.categories).toHaveBeenCalledTimes(2);
  });
  it("applies validated dependencies in order with the exact accepted confirmations", async () => {
    const { service, native, sdk } = setup();
    const items = [profile, competency, category];
    await service.preview(actor, items, "en");
    const operations = sdk.previewConfiguration.mock.calls[0][1].operations;
    expect(operations.map((operation: { operationId: string }) => operation.operationId)).toEqual([
      category.id,
      competency.id,
      profile.id,
    ]);
    expect(native.validateConfigurationReferences).toHaveBeenCalledWith(actor, "en", [
      operations[1].command,
    ]);
    const input = {
      applicationId: randomUUID(),
      previewToken: "preview",
      expectedRevision: 5,
      confirmedDeletionIds: [],
      confirmedVerifierIds: [],
    };
    await expect(service.apply(actor, items, "en", input)).resolves.toEqual({
      applicationId: input.applicationId,
      status: "applied",
    });
    expect(sdk.applyConfiguration).toHaveBeenCalledWith(
      { canManage: true },
      {
        operations,
        applicationId: input.applicationId,
        previewToken: "preview",
        confirmedDeletionIds: [],
        confirmedVerifierIds: [],
      },
    );
  });
  it("keeps the saved verifiers of a competency when the draft leaves them out", async () => {
    const { service, native, sdk } = setup();
    const level = (conditions: unknown[]) => [{ id: "beginner", name: "Beginner", conditions }];
    const condition = (id: string, more = {}) => ({
      id,
      kind: "observation",
      description: id,
      ...more,
    });
    const [saved, added] = [randomUUID(), randomUUID()];
    sdk.catalog.mockResolvedValue(
      page([
        {
          ...competency.value,
          id: competency.id,
          revision: 4,
          levels: level(
            ["omitted", "replaced", "cleared"].map((id) => condition(id, { verifierIds: [saved] })),
          ),
        },
      ]),
    );
    const draft: CreatorItem = {
      ...competency,
      baseRevision: 4,
      value: {
        ...competency.value,
        levels: level([
          condition("omitted"),
          condition("replaced", { verifierIds: [added] }),
          condition("cleared", { verifierIds: [] }),
          condition("new"),
        ]),
      },
    };
    await service.preview(actor, [draft], "en");
    const { operations } = sdk.previewConfiguration.mock.calls[0][1];
    expect(operations[0].command.value.levels).toEqual(
      level([
        condition("omitted", { verifierIds: [saved] }),
        condition("replaced", { verifierIds: [added] }),
        condition("cleared", { verifierIds: [] }),
        condition("new"),
      ]),
    );
    expect(native.validateConfigurationReferences).toHaveBeenCalledWith(actor, "en", [
      operations[0].command,
    ]);
    await service.apply(actor, [draft], "en", {
      applicationId: randomUUID(),
      previewToken: "preview",
      expectedRevision: 5,
      confirmedDeletionIds: [],
      confirmedVerifierIds: [],
    });
    expect(sdk.applyConfiguration.mock.calls[0][1].operations).toEqual(operations);
  });
  it("recovers a committed plugin receipt even if a course or verifier was archived afterwards", async () => {
    const { service, sdk, native } = setup();
    const input = {
      applicationId: randomUUID(),
      previewToken: "reviewed",
      expectedRevision: 5,
      confirmedDeletionIds: [],
      confirmedVerifierIds: [],
    };
    sdk.configurationReceipt.mockResolvedValue({ applicationId: input.applicationId });
    native.validateConfigurationReferences.mockRejectedValue(new Error("course archived"));
    await expect(service.apply(actor, [competency], "en", input)).resolves.toEqual({
      applicationId: input.applicationId,
      status: "applied",
    });
    expect(native.validateConfigurationReferences).not.toHaveBeenCalled();
    expect(sdk.applyConfiguration).not.toHaveBeenCalled();
  });

  it("rejects orphaned selections, invalid definitions, cycles, and non-catalog operations", async () => {
    const { service, sdk } = setup();
    for (const items of [
      [{ ...category, dependencies: [randomUUID()] }],
      [{ ...category, dependencies: [category.id] }],
      [{ ...competency, value: { name: "No levels" } }],
      [{ ...category, kind: "step" as const }],
    ]) {
      await expect(service.preview(actor, items, "en")).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(sdk.previewConfiguration).not.toHaveBeenCalled();
  });
  it("rechecks current permissions and configured references for each preview", async () => {
    const { service, native, sdk } = setup();
    native.buildActorContext.mockResolvedValueOnce({ canManage: false });
    await expect(service.preview(actor, [category], "en")).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    native.validateConfigurationReferences.mockRejectedValueOnce(
      new BadRequestException("competencies.invalidResource"),
    );
    await expect(service.preview(actor, [competency], "en")).rejects.toThrow(
      "competencies.invalidResource",
    );
    expect(sdk.previewConfiguration).not.toHaveBeenCalled();
  });
});
