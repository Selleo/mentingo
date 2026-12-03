import { Type, type Static } from "@sinclair/typebox";

import { messageMentions } from "src/ai/person-references/ai-person-references.schema";
import { assistantHandoffHistorySchema } from "src/assistant/schemas/assistant.schema";
import { UUIDSchema } from "src/common";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";

const revision = Type.Integer({ minimum: 0 });
const text = Type.String({ maxLength: 32000 });
const ids = Type.Array(UUIDSchema, { maxItems: 2000, uniqueItems: true });
const closed = { additionalProperties: false };
export const domainSchema = Type.Union([Type.Literal("competencies"), Type.Literal("automations")]);
export type CreatorDomain = Static<typeof domainSchema>;

export const sessionHistorySchema = Type.Object({
  sessions: Type.Array(
    Type.Object({
      sessionId: UUIDSchema,
      title: Type.String(),
      createdAt: Type.String(),
      lastActivityAt: Type.String(),
      targetId: Type.Union([UUIDSchema, Type.Null()]),
    }),
  ),
  hasMore: Type.Boolean(),
});

export const itemSchema = Type.Object(
  {
    id: UUIDSchema,
    kind: Type.Union([
      Type.Literal("category"),
      Type.Literal("competency"),
      Type.Literal("profile"),
      Type.Literal("settings"),
      Type.Literal("automation"),
      Type.Literal("step"),
      Type.Literal("emailTemplate"),
    ]),
    value: Type.Record(Type.String(), Type.Unknown()),
    operation: Type.Optional(Type.Union([Type.Literal("upsert"), Type.Literal("delete")])),
    baseRevision: Type.Optional(revision),
    dependencies: Type.Optional(ids),
    rationale: Type.Optional(Type.Union([Type.String(), Type.Null()])),
    sourceRefs: Type.Optional(Type.Array(Type.String())),
  },
  closed,
);
export type CreatorItem = Static<typeof itemSchema>;
const turns = Type.Array(
  Type.Object({
    mentions: Type.Optional(messageMentions),
    id: UUIDSchema,
    role: Type.Union([Type.Literal("user"), Type.Literal("assistant")]),
    kind: Type.Optional(Type.Union([Type.Literal("question"), Type.Literal("message")])),
    text: Type.String(),
  }),
);
export const snapshotSchema = Type.Object({
  sessionId: UUIDSchema,
  actorId: UUIDSchema,
  domain: domainSchema,
  revision,
  sequence: revision,
  status: Type.Union([Type.Literal("idle"), Type.Literal("generating"), Type.Literal("failed")]),
  brief: Type.String(),
  items: Type.Array(itemSchema),
  turns,
  handoffHistory: assistantHandoffHistorySchema,
  changedItemIds: Type.Array(UUIDSchema),
  applied: Type.Optional(Type.Boolean()),
});
export type CreatorReadSnapshot = Static<typeof snapshotSchema>;
export const eventPageSchema = Type.Object({
  events: Type.Array(
    Type.Object({
      sequence: revision,
      revision,
      type: Type.String(),
      item: Type.Optional(itemSchema),
      fieldPath: Type.Optional(Type.Array(Type.String())),
      itemId: Type.Optional(UUIDSchema),
      status: Type.Optional(Type.String()),
      message: Type.Optional(Type.String()),
    }),
  ),
  nextSequence: revision,
});
export const openSchema = Type.Object(
  {
    commandId: UUIDSchema,
    personScopeId: Type.Optional(UUIDSchema),
    language: supportedLanguagesSchema,
    brief: text,
    targetId: Type.Optional(UUIDSchema),
    threadId: Type.Optional(UUIDSchema),
    messageId: Type.Optional(UUIDSchema),
  },
  closed,
);
export const commandSchema = Type.Object(
  {
    commandId: UUIDSchema,
    personScopeId: Type.Optional(UUIDSchema),
    expectedRevision: revision,
    type: Type.Union([Type.Literal("generate"), Type.Literal("edit"), Type.Literal("stop")]),
    text: Type.Optional(text),
    items: Type.Optional(Type.Array(itemSchema, { maxItems: 2000 })),
    removeIds: Type.Optional(ids),
    research: Type.Optional(
      Type.Object(
        {
          query: Type.String({ maxLength: 1000 }),
          urls: Type.Array(Type.String({ maxLength: 2048 }), { maxItems: 10 }),
        },
        closed,
      ),
    ),
  },
  closed,
);
export const selectionFields = { expectedRevision: revision, operationIds: Type.Optional(ids) };
export const previewSchema = Type.Object(selectionFields, closed);
export const applySchema = Type.Object(
  {
    ...selectionFields,
    applicationId: UUIDSchema,
    previewToken: Type.String({ maxLength: 512 }),
    confirmedDeletionIds: ids,
    confirmedVerifierIds: ids,
    confirmedSharedTemplateIds: Type.Optional(ids),
  },
  closed,
);
export const previewResultSchema = Type.Object({
  previewToken: Type.String(),
  impact: Type.Record(Type.String(), Type.Unknown()),
  issues: Type.Array(Type.String()),
  deletions: ids,
  verifierIds: ids,
});
export const applyResultSchema = Type.Object({
  applicationId: UUIDSchema,
  status: Type.Literal("applied"),
  targetId: Type.Optional(UUIDSchema),
});
export const sourceSchema = Type.Object({
  id: UUIDSchema,
  name: Type.String(),
  status: Type.Union([Type.Literal("ready"), Type.Literal("mapping_required")]),
  preview: Type.Array(Type.String()),
  mapping: Type.Optional(Type.Union([Type.String(), Type.Null()])),
});
export type CreatorOpen = Static<typeof openSchema>;
export type CreatorCommand = Static<typeof commandSchema>;
export type CreatorSelection = Static<typeof previewSchema>;
export type CreatorApply = Static<typeof applySchema>;
