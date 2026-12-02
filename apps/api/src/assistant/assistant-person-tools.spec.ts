import {
  projectAssistantResult,
  scopedAssistantTool,
  selectedPersonArgument,
} from "./assistant-person-tools";

describe("assistant person references", () => {
  const personal = {
    id: "chosen-private-id",
    firstName: "Distinctive Person",
    email: "private.address@example.invalid",
    login: "target_login",
  };
  it("only exposes explicitly selected people through reference arguments", () => {
    expect(scopedAssistantTool({ name: "list_users", description: "", inputSchema: {} })).toEqual(
      [],
    );
    const [tool] = scopedAssistantTool({ name: "get_user", description: "", inputSchema: {} });
    expect(JSON.stringify(tool.inputSchema)).toContain("personRef");
    expect(selectedPersonArgument({ personRef: "@person_42" })).toBe("@person_42");
    for (const args of [
      { userId: personal.id },
      { personRef: personal.email },
      { personRef: "@person_42", userId: personal.id },
    ])
      expect(() => selectedPersonArgument(args)).toThrow();
  });
  it("projects the paginated group list for the selected person", () => {
    const group = { id: "group-id", name: "Team" };
    const result = projectAssistantResult(
      "list_user_groups",
      {
        structuredContent: {
          data: [{ ...group, members: [personal] }],
          pagination: { totalItems: 1 },
        },
        content: [],
      },
      "@person_42",
    );
    expect(result.structuredContent).toEqual({ personRef: "@person_42", groups: [group] });
    expect(JSON.stringify(result.content)).not.toContain(personal.email);
  });
  it.each(["get_my_user_details", "get_user_details"])(
    "hides extended profile fields in both outputs of %s",
    (tool) => {
      const raw = { structuredContent: { jobTitle: "Synthetic Supervisor" }, content: [] };
      expect(JSON.stringify(projectAssistantResult(tool, raw))).not.toContain(
        "Synthetic Supervisor",
      );
      expect(projectAssistantResult(tool, raw, undefined, true).structuredContent).toEqual(
        raw.structuredContent,
      );
    },
  );

  it("drops person rows and both copies of raw tool output while retaining unrelated content", () => {
    const payload = {
      results: [{ id: "course-id", title: "A course", author: personal }],
      users: [personal],
    };
    const raw = {
      structuredContent: payload,
      content: [{ type: "text" as const, text: JSON.stringify(payload) }],
    };
    const projected = projectAssistantResult("global_search", raw);
    expect(projected.structuredContent).toEqual({
      results: [{ id: "course-id", title: "A course" }],
    });
    for (const secret of Object.values(personal))
      expect(JSON.stringify(projected)).not.toContain(secret);
    const profile = projectAssistantResult(
      "get_user",
      { ...raw, structuredContent: { ...personal, roleSlugs: ["manager"] } },
      "@person_42",
    );
    expect(profile.structuredContent).toEqual({ personRef: "@person_42", roleSlugs: ["manager"] });
    expect(JSON.stringify(profile)).not.toContain(personal.id);
  });
});
