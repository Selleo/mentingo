import { fireEvent, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { CreatorRecordEntry } from "./CreatorRecordEntry";

const open = vi.hoisted(() => vi.fn());
vi.mock("~/api/mutations/liveCreators/useOpenLiveCreator", () => ({
  useOpenLiveCreator: () => ({ mutate: open, isPending: false }),
}));

it("offers requests in place and starts a conversation only when one is chosen", async () => {
  renderWith({ withQuery: true }).render(
    <MemoryRouter>
      <CreatorRecordEntry domain="competencies" kind="profile" id="lead" label="Team Lead" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Ask AI to change “Team Lead”" }));
  const action = await screen.findByText("Suggest missing competencies");
  expect(open).not.toHaveBeenCalled();
  fireEvent.click(action);
  expect(open).toHaveBeenCalledWith(
    { domain: "competencies", input: expect.objectContaining({ targetId: "lead", brief: "" }) },
    expect.any(Object),
  );
});
