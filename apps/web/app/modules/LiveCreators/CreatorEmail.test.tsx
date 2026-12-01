import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { CreatorEmail } from "./CreatorEmail";
import { LiveCreatorContext } from "./liveCreatorContext";

import type { LiveCreatorItem, LiveCreatorSnapshot } from "./liveCreator.types";

vi.mock("~/api/queries/useAutomationTemplates", () => ({
  useAutomationTemplates: () => ({ data: [{ reference: { type: "custom", id: "original" } }] }),
}));
vi.mock("~/api/queries/useGlobalSettings", () => ({ useGlobalSettings: () => ({}) }));
vi.mock("~/hooks/usePlatformLogo", () => ({ usePlatformLogo: () => ({}) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it("defaults saved templates to a private copy and allows choosing and clearing a shared edit", () => {
  const snapshot: LiveCreatorSnapshot = {
    sessionId: "session",
    actorId: "actor",
    domain: "automations",
    revision: 1,
    sequence: 1,
    status: "idle",
    brief: "",
    items: [],
    turns: [],
  };
  const edit = vi.fn().mockResolvedValue(undefined);
  const item: LiveCreatorItem = {
    id: "original",
    kind: "emailTemplate",
    value: { name: { en: "Mail" } },
  };
  const email = (draft: LiveCreatorItem) => (
    <LiveCreatorContext.Provider value={{ snapshot, editing: false, editFailed: false, edit }}>
      <CreatorEmail item={draft} />
    </LiveCreatorContext.Provider>
  );
  const { rerender, container } = render(email(item));
  container.querySelector("details")?.setAttribute("open", "");
  expect(screen.getByRole("radio", { name: "liveCreator.templateCopy" })).toBeChecked();
  fireEvent.click(screen.getByRole("radio", { name: "liveCreator.templateShared" }));
  const shared = { ...item, value: { ...item.value, editShared: true } };
  expect(edit).toHaveBeenLastCalledWith({ items: [shared] });
  rerender(email(shared));
  fireEvent.click(screen.getByRole("radio", { name: "liveCreator.templateCopy" }));
  expect(edit).toHaveBeenLastCalledWith({ items: [item] });
  rerender(email({ ...item, id: "new" }));
  expect(screen.queryByRole("radiogroup")).toBeNull();
});
