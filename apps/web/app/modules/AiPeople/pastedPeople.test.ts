import { expect, it, vi } from "vitest";

import { resolvePastedPeople } from "./pastedPeople";

function setup(duplicate = false) {
  const first = { id: "1", displayName: "Ari Trainer" };
  return {
    available: true,
    scopeId: "scope",
    people: [],
    search: vi.fn().mockResolvedValue(duplicate ? [first, { ...first, id: "2" }] : [first]),
    bind: vi.fn().mockResolvedValue({ ref: "@person_1", displayName: first.displayName }),
  };
}
it("binds repeated pasted mentions once and preserves the surrounding conversation", async () => {
  const selection = setup();
  const result = await resolvePastedPeople(
    "Zapytaj @Ari Trainer.\nAI: @Ari Trainer, kontakt: mail@example.com",
    selection,
    new AbortController().signal,
  );
  expect(result.raw).toBe("Zapytaj @person_1.\nAI: @person_1, kontakt: mail@example.com");
  expect(selection.search).toHaveBeenCalledTimes(1);
  expect(selection.bind).toHaveBeenCalledTimes(1);
});
it("leaves a duplicate for explicit selection", async () => {
  const selection = setup(true);
  const result = await resolvePastedPeople(
    "@Ari Trainer o kurs",
    selection,
    new AbortController().signal,
  );
  expect(result).toEqual({ raw: "@Ari Trainer o kurs", firstUnresolvedEnd: 12 });
  expect(selection.bind).not.toHaveBeenCalled();
});
