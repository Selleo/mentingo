import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

import { ApiClient } from "~/api/api-client";
import { CompetenciesCatalog } from "~/modules/Competencies/components/CompetenciesCatalog";
import { renderWith } from "~/utils/testUtils";

import { CreatorControls } from "./CreatorControls";
import { CreatorSessionProvider } from "./CreatorSessionProvider";

import type { LiveCreatorSnapshot } from "./liveCreator.types";

const preview = vi.hoisted(() => vi.fn());
vi.mock("~/api/mutations/liveCreators/usePreviewLiveCreator", () => ({
  usePreviewLiveCreator: () => ({ mutateAsync: preview }),
}));
vi.mock("~/api/queries/liveCreators/useCompetencyOriginals", () => {
  const talks = {
    id: "talks",
    name: "Negotiation",
    description: "Talks to clients",
    categoryId: "sales",
    levels: [{ id: "basic", name: "Basic", conditions: [] }],
  };
  const data = { categories: [], competencies: [talks], profiles: [] };
  return { useCompetencyOriginals: () => ({ data }) };
});

vi.mock("~/api/queries/liveCreators/useCreatorSources", () => ({
  useCreatorSources: () => ({ data: [], isPending: false, isError: false }),
}));
vi.mock("~/api/queries/liveCreators/useCreatorTurnChanges", () => ({
  useCreatorTurnChanges: () => ({ data: undefined, isError: false }),
}));

vi.mock("~/api/queries", () => ({
  useCurrentUserSuspense: () => ({ data: { firstName: "Test", lastName: "User" } }),
}));

const snapshot: LiveCreatorSnapshot = {
  sessionId: "session",
  actorId: "actor",
  domain: "competencies",
  revision: 1,
  sequence: 1,
  status: "idle",
  brief: "",
  turns: [],
  items: [
    { id: "sales", kind: "category", value: { name: "Sales" } },
    {
      id: "talks",
      kind: "competency",
      baseRevision: 1,
      rationale: "Names a result others can see.",
      value: {
        name: "Negotiation",
        description: "Closes deals with clients",
        categoryId: "sales",
        levels: [],
      },
    },
  ],
};

const renderDraft = async (state = snapshot) => {
  renderWith({ withQuery: true }).render(
    <MemoryRouter>
      <CreatorSessionProvider snapshot={state} submitEdit={vi.fn()}>
        <CompetenciesCatalog onEdit={vi.fn()} onCreate={vi.fn()} />
        <CreatorControls />
      </CreatorSessionProvider>
    </MemoryRouter>,
  );
  await screen.findByRole("button", { name: "Saved skill" });
};

const card = () => {
  const article = screen.getByRole("button", { name: "Negotiation" }).closest("article");
  if (!article) throw new Error("Missing card");
  return within(article);
};

beforeEach(() => {
  const saved = {
    id: "saved",
    name: "Saved skill",
    description: "",
    categoryId: null,
    categoryName: null,
    levels: [],
    archived: false,
    trackCount: 0,
    revision: 1,
  };
  // The changed competency belongs to another page of the catalog.
  const page = { data: { data: { data: [saved], pagination: { totalItems: 300 } } } };
  vi.spyOn(ApiClient.api, "competenciesControllerGetCompetencyCatalog").mockResolvedValue(
    page as never,
  );
  vi.spyOn(ApiClient.api, "competenciesControllerGetCompetencyCategories").mockResolvedValue({
    data: { data: { data: [], pagination: { totalItems: 0 } } },
  } as never);
  preview.mockReset();
  preview.mockResolvedValue({
    previewToken: "token",
    issues: [],
    deletions: [],
    verifierIds: [],
    impact: {},
  });
});

it("shows the difference on the changed element, including a removed level", async () => {
  await renderDraft();
  expect(card().getByText("Talks to", { exact: false, selector: "del" })).toBeVisible();
  expect(card().getByText("Closes deals with", { exact: false, selector: "ins" })).toBeVisible();
  expect(card().getByText("Basic", { selector: "del" })).toBeVisible();
});

it("explains a change where it is", async () => {
  await renderDraft();
  fireEvent.click(card().getByTestId("live-creator-ask-talks"));
  expect(await screen.findByText("Names a result others can see.")).toBeVisible();
});

it("checks the whole draft before applying", async () => {
  await renderDraft();
  // The draft opens at its first change.
  expect(screen.getByText("1 of 2")).toBeVisible();
  expect(preview).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  await waitFor(() =>
    expect(preview).toHaveBeenCalledWith({ expectedRevision: 1, operationIds: ["sales", "talks"] }),
  );
});

it("stops counting a change once AI restores the saved version", async () => {
  const [category, competency] = snapshot.items;
  const value = {
    name: "Negotiation",
    description: "Talks to clients",
    categoryId: "sales",
    levels: [{ id: "basic", name: "Basic", conditions: [] }],
  };
  await renderDraft({ ...snapshot, items: [category, { ...competency, value }] });
  expect(screen.getByText("1 of 1")).toBeVisible();
  expect(screen.queryByText("Changed")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Apply" }));
  await waitFor(() =>
    expect(preview).toHaveBeenCalledWith({ expectedRevision: 1, operationIds: ["sales"] }),
  );
});

it("offers no approval while AI is writing", async () => {
  await renderDraft({ ...snapshot, status: "generating" });
  expect(screen.queryByTestId("live-creator-review-actions")).toBeNull();
});

it("keeps a removed competency in the catalog, crossed out and closed for editing", async () => {
  const [category, competency] = snapshot.items;
  await renderDraft({
    ...snapshot,
    items: [category, { ...competency, operation: "delete", value: {} }],
  });
  expect(card().getByText("Removed")).toBeVisible();
  expect(screen.getByRole("button", { name: "Negotiation" })).toBeDisabled();
});

it("offers suitable requests on a saved competency the draft does not touch", async () => {
  await renderDraft();
  fireEvent.click(screen.getByRole("button", { name: "Ask AI to change “Saved skill”" }));
  expect(await screen.findByText("Add a higher level")).toBeVisible();
});
