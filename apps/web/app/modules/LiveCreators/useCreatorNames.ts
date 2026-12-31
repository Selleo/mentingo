import { AUTOMATION_RECIPIENT_TYPES } from "@repo/shared";
import { uniqBy } from "lodash-es";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import {
  useAutomationRecipientNames,
  type RecipientReference,
} from "~/api/queries/liveCreators/useAutomationRecipientNames";
import { useAutomationEvents } from "~/api/queries/useAutomationEvents";
import { useAutomationTemplates } from "~/api/queries/useAutomationTemplates";
import { useCompetenciesByIds } from "~/api/queries/useCompetenciesByIds";
import { useCompetencyCategories } from "~/api/queries/useCompetencyCategories";
import { useCompetencyOptions } from "~/api/queries/useCompetencyOptions";
import { getConditionFieldOptions } from "~/modules/Admin/Automations/Builder/utils/conditionFields";
import { usePersonDisplay } from "~/modules/AiPeople/personContext";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { projectTemplateOptions } from "./creatorTemplateOptions";

import type { CreatorNames } from "./creatorChangeDetails";
import type { CreatorOriginals } from "./creatorViewContext";
import type { LiveCreatorDomain, LiveCreatorItem } from "./liveCreator.types";

const requirements = z.array(z.object({ competencyId: z.string() })).catch([]);
const stepConfig = z
  .object({
    equals: z.string().optional().catch(undefined),
    recipients: z
      .object({
        groupId: z.string().optional(),
        roleId: z.string().optional(),
        userId: z.string().optional(),
      })
      .optional()
      .catch(undefined),
  })
  .catch({});

/** Resolves the names behind the ids in a draft and in the saved version it changes. */
export function useCreatorNames(
  domain: LiveCreatorDomain,
  items: LiveCreatorItem[],
  originals: CreatorOriginals,
): CreatorNames {
  const { t } = useTranslation();
  const display = usePersonDisplay();
  const language = useLanguageStore((state) => state.language);
  const isCompetencies = domain === "competencies";
  const values = [...items.map((item) => item.value), ...originals.values()];

  const competencyIds = isCompetencies
    ? values.flatMap((value) =>
        requirements.parse(value.requirements).map(({ competencyId }) => competencyId),
      )
    : [];
  const categoryIds = isCompetencies
    ? values.flatMap(({ categoryId }) => (typeof categoryId === "string" ? [categoryId] : []))
    : [];
  const competencies = useCompetenciesByIds([...new Set(competencyIds)].sort()).data ?? [];
  const uniqueCategoryIds = [...new Set(categoryIds)].sort().slice(0, 20);
  const categories =
    useCompetencyCategories(
      { ids: uniqueCategoryIds, page: 1, perPage: 20 },
      uniqueCategoryIds.length > 0,
    ).data?.data ?? [];
  const options = useCompetencyOptions({ language }, isCompetencies).data;

  const events = useAutomationEvents(!isCompetencies).data ?? [];
  const savedTemplates = useAutomationTemplates(!isCompetencies).data ?? [];
  const templates = projectTemplateOptions(savedTemplates, items, language);
  const references = isCompetencies
    ? []
    : values.flatMap(({ config }): RecipientReference[] => {
        const { equals, recipients } = stepConfig.parse(config);
        const { GROUP, ROLE, USER } = AUTOMATION_RECIPIENT_TYPES;
        return [
          ...(z.string().uuid().safeParse(equals).success && equals
            ? [{ type: GROUP, id: equals }]
            : []),
          ...(recipients?.groupId ? [{ type: GROUP, id: recipients.groupId }] : []),
          ...(recipients?.roleId ? [{ type: ROLE, id: recipients.roleId }] : []),
          ...(recipients?.userId ? [{ type: USER, id: recipients.userId }] : []),
        ];
      });
  const recipients =
    useAutomationRecipientNames(uniqBy(references, ({ type, id }) => `${type}:${id}`)).data ?? {};

  return {
    category: (id) => {
      const draft = items.find((item) => item.kind === "category" && item.id === id)?.value.name;
      return typeof draft === "string" ? draft : categories.find((row) => row.id === id)?.name;
    },
    competency: (id) => competencies.find((row) => row.id === id),
    course: (id) => options?.courses.find((course) => course.id === id)?.name,
    person: (id) => {
      const known = options?.people.find((person) => person.id === id)?.name;
      if (known) return known;
      const shown = display(id);
      return shown === id ? undefined : shown;
    },
    template: ({ type, id, key }) => {
      if (type === "builtin")
        return key && t(`emailTemplates.events.${key}`, { defaultValue: undefined });
      return templates.find(({ reference }) => reference.type === "custom" && reference.id === id)
        ?.name;
    },
    conditionField: (field) => {
      const option = events
        .flatMap((event) => getConditionFieldOptions(event))
        .find(({ key }) => key === field);
      return option && t(option.labelKey, { defaultValue: option.label });
    },
    recipient: (id) => recipients[id],
    text: display,
  };
}
