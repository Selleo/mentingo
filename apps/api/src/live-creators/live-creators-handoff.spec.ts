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
import { LiveCreatorsService } from "./live-creators.service";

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
  const command = jest.fn().mockResolvedValue(snapshot);
  const owned = jest
    .fn()
    .mockResolvedValue({ baseline: { context, items: [] }, language: SUPPORTED_LANGUAGES.EN });
  const isAccountActive = jest.fn().mockResolvedValue(true);
  const resolve = jest
    .fn()
    .mockRejectedValue(new BadRequestException("aiPerson.referenceUnavailable"));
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
          isApplied: jest.fn().mockResolvedValue(false),
          receipt: jest.fn(),
          history: jest.fn().mockResolvedValue({ sessions: [], hasMore: false }),
        },
      },
      { provide: LumaService, useValue: { getLumaClient: () => ({ creators: { get, command } }) } },
      { provide: AssistantRepository, useValue: { isAccountActive } },
      ...[
        ConfigService,
        CompetenciesCreatorService,
        CompetenciesService,
        AutomationCreatorService,
        TenantDbRunnerService,
      ].map((provide) => ({ provide, useValue: {} })),
    ],
  }).compile();
  return {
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
    const { service, owned } = await setup({ history });
    const result = await service.get("automations", sessionId, actor);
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
