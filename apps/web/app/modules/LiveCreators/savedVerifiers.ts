import { z } from "zod";

const condition = z.object({ id: z.string(), verifierIds: z.unknown() }).passthrough();
const levels = z.array(z.object({ conditions: z.array(condition) }).passthrough());

/**
 * AI does not see who verifies the conditions of a saved competency, so its draft can leave them
 * out. The server then keeps the saved ones, and the draft has to show the same.
 */
export function withSavedVerifiers(value: Record<string, unknown>, saved?: { levels?: unknown }) {
  const draftLevels = levels.safeParse(value.levels);
  const savedLevels = levels.safeParse(saved?.levels);
  if (!draftLevels.success || !savedLevels.success) return value;
  const verifiers = new Map(
    savedLevels.data
      .flatMap((level) => level.conditions)
      .map(({ id, verifierIds }) => [id, verifierIds]),
  );
  return {
    ...value,
    levels: draftLevels.data.map((level) => ({
      ...level,
      conditions: level.conditions.map((entry) =>
        entry.verifierIds === undefined && entry.kind !== "course" && verifiers.get(entry.id)
          ? { ...entry, verifierIds: verifiers.get(entry.id) }
          : entry,
      ),
    })),
  };
}
