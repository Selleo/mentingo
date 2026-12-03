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
  const { rerender } = render(email(item));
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

it("shows the subject and complete native body in the graph and opens from an accessible button", () => {
  const onOpen = vi.fn();
  const body = "Here is the complete message. ".repeat(20) + "Final instruction.";
  const item: LiveCreatorItem = {
    id: "email",
    kind: "emailTemplate",
    value: {
      baseLanguage: "en",
      name: { en: "Account recovery" },
      subject: { en: "Choose your new password" },
      content: {
        en: {
          content: [
            {
              type: "text",
              content: [{ type: "paragraph", content: [{ type: "text", text: body }] }],
            },
          ],
        },
      },
    },
  };
  render(<CreatorEmail item={item} onOpen={onOpen} />);
  expect(screen.getByRole("article", { name: "Account recovery" })).toBeVisible();
  expect(screen.getByText("Choose your new password")).toBeVisible();
  expect(screen.getByRole("region", { name: "liveCreator.mail.body" })).toHaveTextContent(body);
  const opener = screen.getByRole("button", { name: "liveCreator.mail.open" });
  fireEvent.click(opener);
  expect(onOpen).toHaveBeenCalledWith(opener);
});

it.each([
  { path: ["content", "en", "content", "0"], index: "0" },
  { path: ["content", "en"], index: "1" },
])("anchors the live cursor to the active body block for $path", ({ path, index }) => {
  const item: LiveCreatorItem = {
    id: "writing",
    kind: "emailTemplate",
    value: {
      baseLanguage: "en",
      content: {
        en: {
          content: [
            { type: "divider" },
            { type: "divider" },
            { type: "button", attrs: { label: "Generating" } },
          ],
        },
      },
    },
  };
  const snapshot: LiveCreatorSnapshot = {
    sessionId: "session",
    actorId: "actor",
    domain: "automations",
    revision: 1,
    sequence: 1,
    status: "generating",
    brief: "",
    items: [item],
    turns: [],
    activeField: { itemId: item.id, path },
  };
  render(
    <LiveCreatorContext.Provider
      value={{ snapshot, editing: false, editFailed: false, edit: vi.fn() }}
    >
      <CreatorEmail item={item} onOpen={vi.fn()} />
    </LiveCreatorContext.Provider>,
  );
  expect(
    screen.getByTestId("live-creator-cursor").closest("[data-email-block-index]"),
  ).toHaveAttribute("data-email-block-index", index);
});
