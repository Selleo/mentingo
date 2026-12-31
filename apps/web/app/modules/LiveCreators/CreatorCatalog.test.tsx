import { screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";

import { CompetencyCatalogCard } from "~/modules/Competencies/components/CompetencyCatalogCard";
import { renderWith } from "~/utils/testUtils";

import { projectCompetencyDraft } from "./competencyDraft";
import { CreatorSessionProvider } from "./CreatorSessionProvider";
import { useLiveCreator } from "./liveCreatorContext";

import type { LiveCreatorSnapshot } from "./liveCreator.types";

function Catalog() {
  const session = useLiveCreator();
  const rows = (session?.snapshot.items ?? []).flatMap((item) => {
    const row = projectCompetencyDraft(item, []);
    return row ? [row] : [];
  });
  return rows.map((row) => (
    <CompetencyCatalogCard key={row.id} competency={row} onEdit={() => undefined} />
  ));
}
it("keeps the selected native catalog row focused while two new draft rows appear", () => {
  const snapshot: LiveCreatorSnapshot = {
    sessionId: "session",
    actorId: "actor",
    domain: "competencies",
    revision: 1,
    sequence: 1,
    status: "generating",
    brief: "",
    turns: [],
    items: [{ id: "one", kind: "competency", value: { name: "First competency" } }],
  };
  const submit = vi.fn();
  const view = (state: LiveCreatorSnapshot) => (
    <MemoryRouter>
      <CreatorSessionProvider snapshot={state} submitEdit={submit}>
        <Catalog />
      </CreatorSessionProvider>
    </MemoryRouter>
  );
  const { rerender } = renderWith({ withQuery: true }).render(view(snapshot));
  const first = screen.getByRole("button", { name: "First competency" });
  first.focus();
  rerender(
    view({
      ...snapshot,
      revision: 3,
      sequence: 3,
      activeField: { itemId: "three", path: ["name"] },
      items: [
        ...snapshot.items,
        { id: "two", kind: "competency", value: { name: "Second competency" } },
        { id: "three", kind: "competency", value: { name: "Third competency" } },
      ],
    }),
  );
  expect(screen.getByRole("button", { name: "Second competency" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Third competency" })).toBeVisible();
  expect(first).toHaveFocus();
  expect(submit).not.toHaveBeenCalled();
});
