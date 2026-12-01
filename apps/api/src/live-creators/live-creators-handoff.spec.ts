import { randomUUID } from "node:crypto";

import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { PERMISSIONS, SUPPORTED_LANGUAGES } from "@repo/shared";

import { AssistantRepository } from "src/assistant/assistant.repository";
import { CompetenciesService } from "src/competencies/competencies.service";
import { LumaService } from "src/luma/luma.service";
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
  const module = await Test.createTestingModule({
    providers: [
      LiveCreatorsService,
      { provide: LiveCreatorsRepository, useValue: { owned } },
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
  return { service: module.get(LiveCreatorsService), owned, isAccountActive, get };
}

describe("creator transcript handoff", () => {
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
