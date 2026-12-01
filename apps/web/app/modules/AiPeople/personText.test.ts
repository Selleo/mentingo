import { describe, expect, it } from "vitest";

import { containsUnselectedPerson, personText, mentionAtCaret } from "./personText";

const names = [
  { ref: "@person_42", displayName: "Jan Kowalski" },
  { ref: "@person_77", displayName: "Jan Kowalski" },
];
describe("opaque selected people", () => {
  it("preserves separate identities for equal names when editing the surrounding sentence", () => {
    const value = personText("Tell @person_42 and @person_77.", names, "Person");
    expect(value.visible).toBe("Tell @Jan Kowalski and @Jan Kowalski.");
    expect(value.edit("Please " + value.visible, 7)).toBe("Please Tell @person_42 and @person_77.");
    const second = value.spans[1];
    expect(value.replace(second.start, second.end, "")).toBe("Tell @person_42 and .");
  });
  it("removes the identity when typing inside a selected name, without sending the original name as text", () => {
    const value = personText("Ask @person_42 now", names, "Person");
    expect(value.edit("Ask @Jan Kowalsk now", 16)).toBe("Ask  now");
    expect(value.edit("Ask @Jan Xowalski now", 10)).toBe("Ask X now");
  });
  it("activates only a new mention at the caret and hides unknown IDs", () => {
    const value = personText("Ask @person_42 about @Jan Ko tomorrow", names, "Person");
    expect(mentionAtCaret(value, value.visible.indexOf(" tomorrow"))?.query).toBe("Jan Ko");
    expect(mentionAtCaret(value, 8)).toBeUndefined();
    expect(mentionAtCaret(personText("a@b.com", [], "Person"), 7)).toBeUndefined();
    expect(personText("Ask @person_86", names, "Person").visible).toBe("Ask @Person");
  });
});

it("requires a selected person before sending an @name or forged reference and preserves email addresses", () => {
  expect(containsUnselectedPerson("Ask @Jan today", names)).toBe(true);
  expect(containsUnselectedPerson("Ask @person_88", names)).toBe(true);
  expect(containsUnselectedPerson("a@b.test and @person_42", names)).toBe(false);
});
