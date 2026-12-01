import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { PERMISSIONS } from "@repo/shared";

import { mapCreatorPersonFields } from "src/live-creators/live-creator-person-fields";

import { AiPersonReferencesService, personTokens } from "./ai-person-references.service";

const actor = {
  userId: "author",
  tenantId: "tenant",
  permissions: [PERMISSIONS.AUTOMATION_MANAGE],
};
describe("person reference boundary", () => {
  it("does not offer a verifier directory while the tenant competency plugin is unavailable", async () => {
    const refs = new AiPersonReferencesService(
      {} as never,
      {
        requestWithClient: jest
          .fn()
          .mockResolvedValue({ capabilities: { competencies: { enabled: false } } }),
      } as never,
    );
    await expect(
      refs.search(
        { ...actor, permissions: [PERMISSIONS.COMPETENCIES_MANAGE, PERMISSIONS.COMPETENCIES_USE] },
        "competencies",
        "Any person",
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it("extracts complete opaque tokens from multilingual input, leaving prose untouched", () => {
    expect(personTokens("Sprawdź @person_12, @person_2. Again: @person_12")).toEqual([
      "@person_12",
      "@person_2",
    ]);
  });
  it("rejects foreign, revoked and malformed references even adjacent to valid tokens", async () => {
    const refs = new AiPersonReferencesService({} as never, {} as never);
    jest
      .spyOn(refs, "list")
      .mockResolvedValue([{ ref: "@person_3", displayName: "Selected", description: "example" }]);
    await expect(
      refs.validateText(actor, "automations", "scope", "@person_3"),
    ).resolves.toBeUndefined();
    for (const text of ["@person_3 @person_7", "@person_3a", "@person_0", "@person_"])
      await expect(refs.validateText(actor, "automations", "scope", text)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    await expect(refs.resolve(actor, "automations", "scope", "Sara")).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
  it("inherits only aliases occurring in the authorized handoff transcript", async () => {
    const refs = new AiPersonReferencesService({} as never, {} as never);
    const resolve = jest.spyOn(refs, "resolve").mockRejectedValue(new BadRequestException());
    await expect(
      refs.inherit(actor, "automations", "dest", "thread", "No selected people"),
    ).resolves.toBeUndefined();
    expect(resolve).not.toHaveBeenCalled();
    await expect(
      refs.inherit(actor, "automations", "dest", "thread", "Invite @person_4"),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(resolve).toHaveBeenCalledWith(actor, "assistant", "thread", "@person_4");
  });
  it("replaces recipient and verifier fields and preserves content IDs and labels", async () => {
    const input = {
      id: "object",
      levels: [{ conditions: [{ verifierIds: ["private"] }] }],
      config: { recipients: { type: "user", userId: "private" } },
      description: "existing",
    };
    const replace = jest.fn().mockResolvedValue("@person_5");
    expect(await mapCreatorPersonFields(input, replace)).toEqual({
      id: "object",
      levels: [{ conditions: [{ verifierIds: ["@person_5"] }] }],
      config: { recipients: { type: "user", userId: "@person_5" } },
      description: "existing",
    });
    expect(replace.mock.calls).toEqual([["private"], ["private"]]);
    expect(input.config.recipients.userId).toBe("private");
  });
  it("presents a scoped token and not a UUID in native model field contracts", async () => {
    const schema = {
      properties: {
        roleId: { type: "string", format: "uuid" },
        verifierIds: { type: "array", items: { type: "string", format: "uuid" } },
        userId: { type: "string", format: "uuid" },
      },
    };
    const safe = await mapCreatorPersonFields(schema, jest.fn());
    expect(safe).toEqual({
      properties: {
        roleId: schema.properties.roleId,
        verifierIds: { type: "array", items: { type: "string", pattern: "^@person_[1-9][0-9]*$" } },
        userId: { type: "string", pattern: "^@person_[1-9][0-9]*$" },
      },
    });
  });
});
