import { isEqual, isPlainObject, mapValues, omit, omitBy } from "lodash-es";
import { z } from "zod";

import { withSavedVerifiers } from "./savedVerifiers";

import type { LiveCreatorItem } from "./liveCreator.types";
import type { TFunction } from "i18next";

/** Names for the ids a draft refers to. A missing name is never replaced with the raw id. */
export type CreatorNames = {
  category: (id: string) => string | undefined;
  competency: (id: string) => { name: string; levels: { id: string; name: string }[] } | undefined;
  course: (id: string) => string | undefined;
  person: (id: string) => string | undefined;
  template: (reference: { type?: string; id?: string; key?: string }) => string | undefined;
  conditionField: (field: string) => string | undefined;
  /** A group, role or person chosen as a recipient or in a condition. */
  recipient: (id: string) => string | undefined;
  text: (value: string) => string;
};

export type CreatorChangeRow = {
  key: string;
  label: string;
  before?: string;
  after?: string;
  /** The value changed in a way that has no readable text, such as an order or a hidden option. */
  detailsOnly?: boolean;
};

type Fact = { key: string; label: string; text: string; raw?: unknown };
type Value = Record<string, unknown>;

const text = z.string().catch("");
const record = z.record(z.unknown()).catch({});
const list = z.array(record).catch([]);

/** Reads visible text from an email document without its block structure. */
function documentText(node: unknown): string {
  if (Array.isArray(node)) return node.map(documentText).filter(Boolean).join("\n");
  if (!isPlainObject(node)) return "";
  const { type, text: ownText, content, attrs } = node as Value;
  if (typeof ownText === "string") return ownText;
  const { label, text: attributeText } = record.parse(attrs);
  const attribute = [label, attributeText].find((value) => typeof value === "string");
  if (typeof attribute === "string" && attribute) return attribute;
  if (type === "paragraph" && Array.isArray(content)) return content.map(documentText).join("");
  return documentText(content);
}

/** Localized fields show the language only when there is more than one to tell apart. */
function localizedFacts(
  value: unknown,
  key: string,
  label: string,
  read: (entry: unknown) => string,
) {
  if (typeof value === "string") return [{ key, label, text: value }];
  const entries = Object.entries(record.parse(value));
  return entries.map(([language, entry]) => ({
    key: `${key}:${language}`,
    label: entries.length > 1 ? `${label} (${language.toUpperCase()})` : label,
    text: read(entry),
    raw: entry,
  }));
}

function competencyFacts(value: Value, names: CreatorNames, t: TFunction): Fact[] {
  const categoryId = text.parse(value.categoryId);
  return [
    { key: "name", label: t("competencies.name"), text: text.parse(value.name) },
    {
      key: "description",
      label: t("competencies.description"),
      text: text.parse(value.description),
    },
    {
      key: "category",
      label: t("competencies.category"),
      text: categoryId ? (names.category(categoryId) ?? "") : "",
      raw: categoryId,
    },
    ...list.parse(value.levels).flatMap((level, index) => {
      const levelLabel = t("competencies.levelNumber", { number: index + 1 });
      return [
        { key: `level:${level.id}`, label: levelLabel, text: text.parse(level.name) },
        ...list.parse(level.conditions).map((condition) => {
          const course = names.course(text.parse(condition.resourceId));
          const verifiers = z
            .array(z.string())
            .catch([])
            .parse(condition.verifierIds)
            .map(names.person)
            .filter(Boolean)
            .join(", ");
          const kind = t(`competencies.kind.${text.parse(condition.kind)}`);
          return {
            key: `condition:${level.id}:${condition.id}`,
            label: `${levelLabel} · ${kind}`,
            text: [text.parse(condition.description), course, verifiers]
              .filter((part, partIndex, parts) => part && parts.indexOf(part) === partIndex)
              .join(" · "),
            raw: condition,
          };
        }),
      ];
    }),
  ];
}

function profileFacts(value: Value, names: CreatorNames, t: TFunction): Fact[] {
  return [
    { key: "name", label: t("competencies.name"), text: text.parse(value.name) },
    {
      key: "description",
      label: t("competencies.description"),
      text: text.parse(value.description),
    },
    ...list.parse(value.requirements).map((requirement) => {
      const competency = names.competency(text.parse(requirement.competencyId));
      const level = competency?.levels.find(({ id }) => id === requirement.levelId);
      return {
        key: `requirement:${requirement.competencyId}`,
        label: competency?.name ?? t("competencies.recordKinds.competency"),
        text: level?.name ?? t("competencies.requiredLevel"),
        raw: requirement.levelId,
      };
    }),
  ];
}

function recipientText(value: unknown, names: CreatorNames, t: TFunction) {
  const recipients = record.parse(value);
  const type = text.parse(recipients.type) || "event";
  const audience = text.parse(recipients.audience);
  if (audience)
    return t(`automationBuilder.recipients.courseCompletionAudiences.${audience}`, {
      defaultValue: t("automationBuilder.recipients.event"),
    });
  const target = names.recipient(
    text.parse(recipients.groupId ?? recipients.roleId ?? recipients.userId),
  );
  return [t(`automationBuilder.recipients.${type}`), target].filter(Boolean).join(": ");
}

function stepFacts(value: Value, names: CreatorNames, t: TFunction): Fact[] {
  const config = record.parse(value.config);
  const placement: Fact = {
    key: "placement",
    label: t("liveCreator.reviewing.placement"),
    text: "",
    raw: [value.parentId ?? null, value.position ?? 0],
  };
  if (value.type === "trigger") {
    const event = text.parse(config.eventKind);
    return [
      {
        key: "event",
        label: t("automationView.card.when"),
        text: event ? t(`emailTemplates.events.${event}`, { defaultValue: event }) : "",
      },
    ];
  }
  if (value.type === "condition") {
    const field = text.parse(config.field);
    const group = names.recipient(text.parse(config.equals));
    return [
      {
        key: "condition",
        label: t("automationView.card.if"),
        text: [
          names.conditionField(field) ?? (field && t("automationBuilder.condition.title")),
          group && t("automationBuilder.condition.groupIs", { group }),
        ]
          .filter(Boolean)
          .join(" "),
        raw: config,
      },
      placement,
    ];
  }
  const template = record.parse(config.template);
  return [
    {
      key: "template",
      label: t("liveCreator.kind.emailTemplate"),
      text:
        names.template({
          type: text.parse(template.type),
          id: text.parse(template.id),
          key: text.parse(template.key),
        }) ?? "",
      raw: config.template ?? null,
    },
    {
      key: "recipients",
      label: t("automationBuilder.recipients.title"),
      text: recipientText(config.recipients, names, t),
      raw: config.recipients ?? { type: "event" },
    },
    {
      key: "mappings",
      label: t("automationBuilder.mapping.title"),
      text: "",
      raw: config.mappings ?? {},
    },
    placement,
  ];
}

function emailFacts(value: Value, t: TFunction): Fact[] {
  const plain = (entry: unknown) => text.parse(entry);
  return [
    ...localizedFacts(value.name, "name", t("emailTemplates.ui.name"), plain),
    ...localizedFacts(value.subject, "subject", t("emailTemplates.ui.subject"), plain),
    ...localizedFacts(value.content, "content", t("liveCreator.mail.body"), documentText),
    ...(value.editShared === true
      ? [
          {
            key: "scope",
            label: t("liveCreator.templateScope"),
            text: t("liveCreator.templateShared"),
          },
        ]
      : []),
  ];
}

function facts(kind: LiveCreatorItem["kind"], value: Value, names: CreatorNames, t: TFunction) {
  switch (kind) {
    case "competency":
      return competencyFacts(value, names, t);
    case "profile":
      return profileFacts(value, names, t);
    case "category":
      return [{ key: "name", label: t("competencies.name"), text: text.parse(value.name) }];
    case "settings":
      return [
        {
          key: "warningDays",
          label: t("competencies.warningDays"),
          text: typeof value.warningDays === "number" ? String(value.warningDays) : "",
        },
      ];
    case "automation":
      return [
        { key: "name", label: t("automations.name"), text: text.parse(value.name) },
        {
          key: "description",
          label: t("automations.descriptionLabel"),
          text: text.parse(value.description),
        },
      ];
    case "step":
      return stepFacts(value, names, t);
    case "emailTemplate":
      return emailFacts(value, t);
  }
}

/** Keys that only identify a record or describe its storage. */
const INTERNAL_KEYS = [
  "id",
  "revision",
  "automationId",
  "archived",
  "trackCount",
  "categoryName",
  "competencyCount",
  "assignedPeopleCount",
  "rootStepId",
];

/** A draft leaves out what a saved record stores as null or an empty list. Both mean "not set". */
function withoutUnset(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutUnset);
  if (!isPlainObject(value)) return value;
  return omitBy(
    mapValues(value as Value, withoutUnset),
    (entry) => entry === null || entry === undefined || (Array.isArray(entry) && !entry.length),
  );
}

const isSame = (before: unknown, after: unknown) =>
  isEqual(withoutUnset(before), withoutUnset(after));

/** Lists what changed in one item as sentences an administrator can read, never as field paths. */
export function describeCreatorChange({
  kind,
  before,
  after: draft,
  names,
  t,
}: {
  kind: LiveCreatorItem["kind"];
  before?: Value | null;
  after?: Value | null;
  names: CreatorNames;
  t: TFunction;
}): CreatorChangeRow[] {
  const after =
    draft && before && kind === "competency" ? withSavedVerifiers(draft, before) : draft;
  const previous = new Map(
    (before ? facts(kind, before, names, t) : []).map((fact) => [fact.key, fact]),
  );
  const next = new Map((after ? facts(kind, after, names, t) : []).map((fact) => [fact.key, fact]));
  const rows: CreatorChangeRow[] = [];
  for (const key of new Set([...next.keys(), ...previous.keys()])) {
    const old = previous.get(key);
    const current = next.get(key);
    const label = current?.label ?? old?.label ?? "";
    const oldText = old && names.text(old.text).trim();
    const currentText = current && names.text(current.text).trim();
    if ((oldText ?? "") !== (currentText ?? "")) {
      rows.push({ key, label, before: oldText || undefined, after: currentText || undefined });
    } else if (old && current && !isSame(old.raw, current.raw)) {
      rows.push({ key, label, detailsOnly: true });
    }
  }
  // A difference without readable text must still be visible before the author approves it.
  if (
    !rows.length &&
    before &&
    after &&
    !isSame(omit(before, INTERNAL_KEYS), omit(after, INTERNAL_KEYS))
  )
    rows.push({ key: "other", label: t("liveCreator.reviewing.otherSettings"), detailsOnly: true });
  return rows;
}
