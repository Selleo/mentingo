import { BadRequestException } from "@nestjs/common";

/** Restrict substitution to native identity fields. IDs of content, roles and groups remain native. */
export async function mapCreatorPersonFields(
  value: unknown,
  map: (id: string) => Promise<string>,
  field?: string,
): Promise<unknown> {
  if (typeof value === "string" && (field === "userId" || field === "verifierIds"))
    return map(value);
  if (Array.isArray(value))
    return Promise.all(value.map((entry) => mapCreatorPersonFields(entry, map, field)));
  if (value === null || typeof value !== "object") return value;
  const entries = await Promise.all(
    Object.entries(value).map(async ([key, entry]) => {
      if (key === "userId" && entry && typeof entry === "object" && "type" in entry)
        return [key, { type: "string", pattern: "^@person_[1-9][0-9]*$" }];
      if (key === "verifierIds" && entry && typeof entry === "object" && "items" in entry)
        return [key, { ...entry, items: { type: "string", pattern: "^@person_[1-9][0-9]*$" } }];
      if ((key === "verifierIds" || key === "userId") && typeof entry === "number")
        throw new BadRequestException("aiPerson.referenceUnavailable");
      return [key, await mapCreatorPersonFields(entry, map, key)];
    }),
  );
  return Object.fromEntries(entries);
}
