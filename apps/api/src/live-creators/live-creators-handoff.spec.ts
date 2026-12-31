import { randomUUID } from "node:crypto";

import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { PERMISSIONS, SUPPORTED_LANGUAGES } from "@repo/shared";

import { AiPersonReferencesService } from "src/ai/person-references/ai-person-references.service";
import { AssistantRepository } from "src/assistant/assistant.repository";
import { CompetenciesService } from "src/competencies/competencies.service";
import { LumaService } from "src/luma/luma.service";
import { PermissionsService } from "src/permissions/permissions.service";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { AutomationCreatorService } from "./automation-creator.service";
import { CompetenciesCreatorService } from "./competencies-creator.service";
import { LiveCreatorsRepository } from "./live-creators.repository";
import { LiveCreatorsService, selectedItems } from "./live-creators.service";

import type { CurrentUserType } from "src/common/types/current-user.type";

const actor: CurrentUserType = {
  userId: randomUUID(),
  tenantId: randomUUID(),
  email: "author@example.test",
  roleSlugs: [],
  permissions: [PERMISSIONS.AUTOMATION_MANAGE],
};
const sessionId = randomUUID();
const history = [
  { role: "user", text: "Welcome warehouse staff." },
  { role: "assistant", text: "Open the automation creator." },
];
const turns = [{ id: randomUUID(), role: "user", text: "Change the subject." }];

async function setup(context: unknown) {
  const snapshot = {
    sessionId,
    actorId: actor.userId,
    domain: "automations",
    revision: 1,
    sequence: 1,
    status: "idle",
    brief: "Create welcome automation",
    items: [],
    turns,
  };
  const get = jest.fn().mockResolvedValue(snapshot);
  const open = jest.fn().mockResolvedValue(snapshot);
  const isApplied = jest.fn().mockResolvedValue(false);
  const command = jest.fn().mockResolvedValue(snapshot);
  const owned = jest
    .fn()
    .mockResolvedValue({ baseline: { context, items: [] }, language: SUPPORTED_LANGUAGES.EN });
  const isAccountActive = jest.fn().mockResolvedValue(true);
  const resolve = jest
    .fn()
    .mockRejectedValue(new BadRequestException("aiPerson.referenceUnavailable"));
  const storedReferences = jest.fn().mockResolvedValue(new Map());
  const module = await Test.createTestingModule({
    providers: [
      LiveCreatorsService,
      {
        provide: PermissionsService,
        useValue: {
          getUserAccess: jest
            .fn()
            .mockResolvedValue({ permissions: actor.permissions, roleSlugs: actor.roleSlugs }),
        },
      },
      {
        provide: AiPersonReferencesService,
        useValue: {
          storedReferences,
          adopt: jest.fn(),
          list: jest.fn().mockResolvedValue([]),
          validateText: jest.fn(),
          resolve,
        },
      },
      {
        provide: LiveCreatorsRepository,
        useValue: {
          owned,
          markActivity: jest.fn(),
          isApplied,
          open: jest.fn().mockResolvedValue({
            id: sessionId,
            language: SUPPORTED_LANGUAGES.EN,
            baseline: { context, projectedItems: [], brief: "Draft" },
          }),
          receipt: jest.fn(),
          history: jest.fn().mockResolvedValue({ sessions: [], hasMore: false }),
        },
      },
      {
        provide: LumaService,
        useValue: { getLumaClient: () => ({ creators: { get, command, open } }) },
      },
      { provide: AssistantRepository, useValue: { isAccountActive } },
      {
        provide: AutomationCreatorService,
        useValue: { context: jest.fn().mockResolvedValue({ context, items: [] }) },
      },
      {
        provide: TenantDbRunnerService,
        useValue: {
          transaction: (operation: () => unknown) => operation(),
          transactionWithHandle: (operation: (tx: { execute: jest.Mock }) => unknown) =>
            operation({ execute: jest.fn() }),
        },
      },
      ...[ConfigService, CompetenciesCreatorService, CompetenciesService].map((provide) => ({
        provide,
        useValue: {},
      })),
    ],
  }).compile();
  return {
    storedReferences,
    open,
    isApplied,
    service: module.get(LiveCreatorsService),
    permissions: module.get(PermissionsService),
    owned,
    isAccountActive,
    get,
    command,
    resolve,
  };
}

describe("creator transcript handoff", () => {
  it("returns an existing session on open replay without resubmitting its mutable person context", async () => {
    const { service, get, open } = await setup({});
    await service.open(
      "automations",
      { commandId: randomUUID(), brief: "Draft", language: SUPPORTED_LANGUAGES.EN },
      actor,
    );
    expect(get).toHaveBeenCalledWith(sessionId, actor.userId);
    expect(open).not.toHaveBeenCalled();
  });

  it("finishes opening after Core committed but the Luma session was never created", async () => {
    const { service, get, open } = await setup({});
    get.mockRejectedValueOnce({ isAxiosError: true, response: { status: 404 } });
    await service.open(
      "automations",
      { commandId: randomUUID(), brief: "Draft", language: SUPPORTED_LANGUAGES.EN },
      actor,
    );
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId, actorId: actor.userId, brief: "Draft" }),
    );
  });

  it("keeps applied conversations readable and rejects later draft and file writes", async () => {
    const { service, isApplied, command } = await setup({});
    isApplied.mockResolvedValue(true);
    expect((await service.get("automations", sessionId, actor)).applied).toBe(true);
    await expect(
      service.command("automations", sessionId, actor, {
        commandId: randomUUID(),
        expectedRevision: 1,
        type: "edit",
        items: [],
      }),
    ).rejects.toThrow("creator.applicationConflict");
    const upload = jest.fn();
    await expect(service.changeSources("automations", sessionId, actor, upload)).rejects.toThrow(
      "creator.applicationConflict",
    );
    expect(command).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });
  it("accepts updates to any saved competency but not a changed revision of the opened one", () => {
    const item = { id: randomUUID(), kind: "competency" as const, baseRevision: 3, value: {} };
    const opened = { ...item, baseRevision: 2 };
    expect(() => selectedItems([item], { expectedRevision: 1 }, [opened], "competencies")).toThrow(
      BadRequestException,
    );
    expect(selectedItems([item], { expectedRevision: 1 }, [], "competencies")).toEqual([item]);
    expect(selectedItems([item], { expectedRevision: 1 }, [item], "competencies")).toEqual([item]);
  });

  it("checks use permission before opening a competency session", async () => {
    const { service } = await setup({});
    await expect(
      service.open(
        "competencies",
        { commandId: randomUUID(), brief: "Draft", language: SUPPORTED_LANGUAGES.EN },
        { ...actor, permissions: [PERMISSIONS.COMPETENCIES_MANAGE] },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("compares saved verifier references without rebinding on repeated reads", async () => {
    const { service, owned, get, resolve } = await setup({});
    const item = { id: randomUUID(), kind: "step", value: { userId: "@person_9" } };
    owned.mockResolvedValue({
      baseline: { items: [{ ...item, value: { userId: randomUUID() } }], projectedItems: [item] },
    });
    get.mockResolvedValue({ sessionId, domain: "automations", items: [item], turns: [] });
    for (let read = 0; read < 2; read++)
      expect((await service.get("automations", sessionId, actor)).changedItemIds).toEqual([]);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("reads legacy baselines with one scoped lookup, including archived verifiers", async () => {
    const { service, owned, get, storedReferences, resolve } = await setup({});
    const first = randomUUID();
    const second = randomUUID();
    const item = {
      id: randomUUID(),
      kind: "competency",
      value: { levels: [{ conditions: [{ verifierIds: [first, second] }] }] },
    };
    storedReferences.mockResolvedValue(
      new Map([
        [first, "@person_11"],
        [second, "@person_12"],
      ]),
    );
    owned.mockResolvedValue({ baseline: { items: [item] } });
    get.mockResolvedValue({
      sessionId,
      domain: "automations",
      items: [
        {
          ...item,
          value: { levels: [{ conditions: [{ verifierIds: ["@person_11", "@person_12"] }] }] },
        },
      ],
      turns: [],
    });
    expect((await service.get("automations", sessionId, actor)).changedItemIds).toEqual([]);
    expect(storedReferences).toHaveBeenCalledTimes(1);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("rejects a revoked recipient before native apply, even when the producer returns the frozen revision", async () => {
    const { service, command, resolve } = await setup({});
    const item = {
      id: randomUUID(),
      kind: "step",
      value: { config: { recipients: { type: "user", userId: "@person_10" } } },
    };
    command.mockResolvedValue({ status: "idle", revision: 1, items: [item] });
    const selection = { expectedRevision: 1 };
    await expect(
      service.review("automations", sessionId, actor, selection, {
        ...selection,
        applicationId: randomUUID(),
        previewToken: "previously approved",
        confirmedDeletionIds: [],
        confirmedVerifierIds: [],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(resolve).toHaveBeenCalledWith(actor, "automations", sessionId, "@person_10");
  });
  it("rejects a stale role token when the currently stored permissions no longer allow apply", async () => {
    const { service, get, permissions } = await setup({});
    jest.spyOn(permissions, "getUserAccess").mockResolvedValue({ permissions: [], roleSlugs: [] });
    await expect(
      service.review("automations", sessionId, actor, { expectedRevision: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(get).not.toHaveBeenCalled();
  });
  it("checks management access before browsing history", async () => {
    const { service } = await setup({});
    await expect(
      service.history("automations", { ...actor, permissions: [] }, "", 0),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.history("automations", actor, "", 0)).resolves.toEqual({
      sessions: [],
      hasMore: false,
    });
  });
  it("restores both authenticated speakers separately from creator turns on read and edit", async () => {
    const { service, owned, get } = await setup({ history });
    const snapshot = await get();
    get.mockResolvedValue({ ...snapshot, turns: turns.map((turn) => ({ ...turn, kind: null })) });
    const result = await service.get("automations", sessionId, actor);
    expect(result.turns[0]).not.toHaveProperty("kind");
    expect(owned).toHaveBeenCalledWith(sessionId, "automations", actor);
    expect(result).toMatchObject({ handoffHistory: history, turns });
    expect(
      await service.command("automations", sessionId, actor, {
        type: "edit",
        expectedRevision: 1,
        commandId: randomUUID(),
        items: [],
      }),
    ).toMatchObject({ handoffHistory: history, turns });
  });
  it.each([{}, { history: [] }, { history: [{ role: "system", text: "private context" }] }])(
    "shows no assistant transcript for a direct, legacy or malformed baseline",
    async (context) => {
      const { service } = await setup(context);
      expect((await service.get("automations", sessionId, actor)).handoffHistory).toEqual([]);
    },
  );
  it("requires the current owner's account and permission before serving a saved transcript", async () => {
    const { service, isAccountActive, owned, get } = await setup({ history });
    await expect(
      service.get("automations", sessionId, { ...actor, permissions: [] }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(owned).not.toHaveBeenCalled();
    isAccountActive.mockResolvedValue(false);
    await expect(service.get("automations", sessionId, actor)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    owned.mockRejectedValue(new NotFoundException());
    await expect(
      service.get("automations", sessionId, { ...actor, userId: randomUUID() }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(get).not.toHaveBeenCalled();
  });
});
