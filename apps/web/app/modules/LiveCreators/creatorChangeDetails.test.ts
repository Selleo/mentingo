import { describe, expect, it } from "vitest";

import { describeCreatorChange } from "./creatorChangeDetails";

import type { CreatorNames } from "./creatorChangeDetails";
import type { TFunction } from "i18next";

const t = ((key: string, values?: { number?: number; group?: string }) =>
  [key, values?.number, values?.group].filter(Boolean).join(" ")) as unknown as TFunction;

const names: CreatorNames = {
  category: (id) => ({ sales: "Sales" })[id],
  competency: (id) =>
    id === "feedback"
      ? {
          name: "Giving feedback",
          levels: [
            { id: "basic", name: "Basic" },
            { id: "expert", name: "Expert" },
          ],
        }
      : undefined,
  course: () => undefined,
  person: () => undefined,
  template: ({ id }) => (id === "mail" ? "Welcome email" : undefined),
  conditionField: () => undefined,
  recipient: (id) => ({ team: "Onboarding" })[id],
  text: (value) => value,
};
const levels = [
  { id: "one", name: "Basic", conditions: [{ id: "c", kind: "document", description: "Badge" }] },
];

describe("describeCreatorChange", () => {
  it("lists only the fields that differ and names the category", () => {
    const before = { name: "Feedback", description: "Same", categoryId: null, levels };
    expect(
      describeCreatorChange({
        kind: "competency",
        before: { ...before, revision: 3, trackCount: 1 },
        after: { ...before, name: "Giving feedback", categoryId: "sales" },
        names,
        t,
      }),
    ).toEqual([
      expect.objectContaining({ before: "Feedback", after: "Giving feedback" }),
      expect.objectContaining({ label: "competencies.category", after: "Sales" }),
    ]);
  });

  it("treats a left out value and an empty one as the same, but not a removed verifier", () => {
    const [level] = levels;
    const withVerifiers = (verifierIds: string[]) => [
      { ...level, conditions: [{ ...level.conditions[0], verifierIds }] },
    ];
    const compare = (verifierIds: string[], after: unknown = levels) =>
      describeCreatorChange({
        kind: "competency",
        before: { name: "Feedback", levels: withVerifiers(verifierIds) },
        after: { name: "Feedback", levels: after },
        names,
        t,
      });
    expect(compare([])).toEqual([]);
    expect(compare(["person"], withVerifiers([]))).toEqual([
      expect.objectContaining({ detailsOnly: true }),
    ]);
  });

  it("does not report saved verifiers as removed when the draft leaves them out", () => {
    const withVerifiers = (verifierIds?: string[]) => ({
      name: "Feedback",
      levels: [{ ...levels[0], conditions: [{ ...levels[0].conditions[0], verifierIds }] }],
    });
    const rows = (after: ReturnType<typeof withVerifiers>) =>
      describeCreatorChange({
        kind: "competency",
        before: withVerifiers(["anna"]),
        after,
        names: { ...names, person: () => "Anna" },
        t,
      });
    expect(rows(withVerifiers())).toEqual([]);
    expect(rows(withVerifiers([]))).toMatchObject([{ before: "Badge · Anna", after: "Badge" }]);
  });

  it("matches levels by identity, so an inserted level is one addition", () => {
    const rows = describeCreatorChange({
      kind: "competency",
      before: { name: "Feedback", levels },
      after: { name: "Feedback", levels: [{ id: "zero", name: "Starter" }, ...levels] },
      names,
      t,
    });
    expect(rows).toEqual([expect.objectContaining({ before: undefined, after: "Starter" })]);
  });

  it("shows a required level by name and never a raw id", () => {
    const profile = (levelId: string, competencyId = "feedback") => ({
      name: "Leader",
      requirements: [{ competencyId, levelId }],
    });
    expect(
      describeCreatorChange({
        kind: "profile",
        before: profile("basic"),
        after: profile("expert"),
        names,
        t,
      }),
    ).toEqual([
      expect.objectContaining({ label: "Giving feedback", before: "Basic", after: "Expert" }),
    ]);
    const unresolved = describeCreatorChange({
      kind: "profile",
      before: profile("raw-before", "raw-id"),
      after: profile("raw-after", "raw-id"),
      names,
      t,
    });
    expect(unresolved).toEqual([expect.objectContaining({ detailsOnly: true })]);
    expect(JSON.stringify(unresolved.map(({ key: _key, ...row }) => row))).not.toContain("raw-");
  });

  it("still reports a difference it has no words for", () => {
    const step = (mappings: object) => ({
      type: "send_email",
      parentId: "trigger",
      position: 0,
      config: { template: { type: "custom", id: "mail" }, mappings },
    });
    expect(
      describeCreatorChange({
        kind: "step",
        before: step({}),
        after: step({ name: { type: "static", value: "x" } }),
        names,
        t,
      }),
    ).toEqual([{ key: "mappings", label: "automationBuilder.mapping.title", detailsOnly: true }]);
    expect(
      describeCreatorChange({
        kind: "category",
        before: { name: "Sales" },
        after: { name: "Sales", color: "blue" },
        names,
        t,
      }),
    ).toEqual([expect.objectContaining({ detailsOnly: true })]);
  });

  it("reads an email as text and labels languages only when there are several", () => {
    const content = (text: string) => ({
      type: "doc",
      content: [
        { type: "text", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
      ],
    });
    const rows = describeCreatorChange({
      kind: "emailTemplate",
      before: { subject: { en: "Hello", pl: "Cześć" }, content: { en: content("Welcome") } },
      after: { subject: { en: "Hi", pl: "Cześć" }, content: { en: content("Welcome back") } },
      names,
      t,
    });
    expect(rows).toEqual([
      expect.objectContaining({ label: "emailTemplates.ui.subject (EN)", after: "Hi" }),
      expect.objectContaining({ label: "liveCreator.mail.body", after: "Welcome back" }),
    ]);
  });

  it("names the group chosen as a recipient", () => {
    const rows = describeCreatorChange({
      kind: "step",
      before: null,
      after: { type: "send_email", config: { recipients: { type: "group", groupId: "team" } } },
      names,
      t,
    });
    expect(rows).toEqual([
      expect.objectContaining({ after: "automationBuilder.recipients.group: Onboarding" }),
    ]);
  });
});
