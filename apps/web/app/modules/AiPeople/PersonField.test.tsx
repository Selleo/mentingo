import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { PersonContext } from "./personContext";
import { PersonField } from "./PersonField";

import type { PersonLabel } from "./personText";

it("disambiguates identical names, binds a choice, and renders/removes the resolved token", async () => {
  const search = vi.fn().mockResolvedValue([
    { id: "first", displayName: "Jan Nowak", description: "jan.one@example.test" },
    { id: "second", displayName: "Jan Nowak", description: "jan.two@example.test" },
  ]);
  const bind = vi.fn();
  function Form() {
    const [value, setValue] = useState("");
    const [people, setPeople] = useState<PersonLabel[]>([]);
    return (
      <PersonContext.Provider
        value={{
          available: true,
          scopeId: "scope",
          people,
          search,
          bind: async (id) => {
            bind(id);
            const person = { ref: "@person_24", displayName: "Jan Nowak" };
            setPeople([person]);
            return person;
          },
        }}
      >
        <PersonField aria-label="Message" value={value} onValueChange={setValue} />
        <output data-testid="wire">{value}</output>
      </PersonContext.Provider>
    );
  }
  renderWith().render(<Form />);
  const input = screen.getByRole("textbox", { name: "Message" });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: "Ask @Jan" } });
  const list = await screen.findByRole("listbox");
  expect(await within(list).findByText("jan.one@example.test")).toBeVisible();
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(bind).toHaveBeenCalledWith("second"));
  await waitFor(() => expect(input).toHaveValue("Ask @Jan Nowak "));
  expect(screen.getByTestId("wire")).toHaveTextContent("Ask @person_24");
  expect(input.parentElement?.querySelector("[data-person-mention]")).toHaveTextContent(
    "@Jan Nowak",
  );
  expect(screen.queryByRole("button", { name: "Remove Jan Nowak" })).toBeNull();
  const textarea = screen.getByRole("textbox") as HTMLTextAreaElement;
  textarea.setSelectionRange(7, 7);
  fireEvent.click(textarea);
  expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([4, 14]);
  fireEvent.change(input, { target: { value: "Ask  ", selectionStart: 4 } });
  expect(input).toHaveValue("Ask  ");
  expect(screen.getByTestId("wire")).not.toHaveTextContent("@person_24");
});
