import { AUTOMATION_PLACEHOLDER_TYPES, isSupportedLanguage } from "@repo/shared";
import { z } from "zod";

import type { LiveCreatorItem } from "./liveCreator.types";
import type { AutomationPlaceholderValue, SupportedLanguages } from "@repo/shared";
import type { AutomationTemplateOption } from "~/modules/Admin/Automations/automations.types";

const json: z.ZodType<AutomationPlaceholderValue> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(json), z.record(json)]),
);
const placeholders = z
  .array(
    z.object({
      name: z.string(),
      label: z.string().optional(),
      type: z.nativeEnum(AUTOMATION_PLACEHOLDER_TYPES),
      required: z.boolean().default(false),
      sampleValue: json.default(null),
      description: z.string().optional(),
    }),
  )
  .catch([]);
export function templateOption(
  item: LiveCreatorItem,
  language: SupportedLanguages,
): AutomationTemplateOption {
  const rawLanguage = item.value.baseLanguage;
  const baseLanguage =
    typeof rawLanguage === "string" && isSupportedLanguage(rawLanguage) ? rawLanguage : language;
  const names = z.record(z.string()).catch({}).parse(item.value.name);
  return {
    reference: { type: "custom", id: item.id },
    baseLanguage,
    name: names[language] ?? names[baseLanguage] ?? "",
    placeholders: placeholders
      .parse(item.value.placeholders)
      .map((entry) => ({ ...entry, label: entry.label ?? entry.name })),
  };
}
export function projectTemplateOptions(
  original: AutomationTemplateOption[],
  items: LiveCreatorItem[],
  language: SupportedLanguages,
) {
  const drafts = items.filter((item) => item.kind === "emailTemplate");
  const changed = new Set(drafts.map((item) => item.id));
  return [
    ...original.filter(
      (option) => option.reference.type !== "custom" || !changed.has(option.reference.id),
    ),
    ...drafts
      .filter((item) => item.operation !== "delete")
      .map((item) => templateOption(item, language)),
  ];
}
