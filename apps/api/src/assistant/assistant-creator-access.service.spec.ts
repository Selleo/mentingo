import { PERMISSIONS, type PermissionKey } from "@repo/shared";

import { AssistantCreatorAccessService } from "./assistant-creator-access.service";

import type { CompetenciesClientService } from "src/competencies/competencies-client.service";
import type { EnvService } from "src/env/services/env.service";
import type { PermissionsService } from "src/permissions/permissions.service";

describe("AssistantCreatorAccessService", () => {
  function setup(grants: PermissionKey[], enabled = true, courseGenerationEnabled = true) {
    const access = { getUserAccess: jest.fn().mockResolvedValue({ permissions: grants }) };
    const plugin = {
      requestWithClient: jest
        .fn()
        .mockResolvedValue({ capabilities: { competencies: { enabled } } }),
    };
    return {
      service: new AssistantCreatorAccessService(
        access as unknown as PermissionsService,
        plugin as unknown as CompetenciesClientService,
        {
          getLumaConfigured: jest.fn().mockResolvedValue({ courseGenerationEnabled }),
        } as unknown as EnvService,
      ),
      plugin,
    };
  }
  it("lists creators only for granted native actions and checks plugin entitlement", async () => {
    const { service, plugin } = setup([
      PERMISSIONS.COURSE_CREATE,
      PERMISSIONS.AUTOMATION_MANAGE,
      PERMISSIONS.COMPETENCIES_MANAGE,
    ]);
    await expect(service.available("manager")).resolves.toEqual(["automations"]);
    expect(plugin.requestWithClient).not.toHaveBeenCalled();
    const grants = [
      PERMISSIONS.COURSE_CREATE,
      PERMISSIONS.COURSE_AI_GENERATION,
      PERMISSIONS.COMPETENCIES_USE,
      PERMISSIONS.COMPETENCIES_MANAGE,
    ];
    await expect(setup(grants, true, false).service.available("manager")).resolves.toEqual([
      "competencies",
    ]);
    await expect(setup(grants, false).service.available("manager")).resolves.toEqual(["courses"]);
    await expect(setup(grants).service.available("manager")).resolves.toEqual([
      "courses",
      "competencies",
    ]);
  });
});
