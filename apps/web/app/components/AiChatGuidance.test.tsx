import { fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { AiChatGuidance } from "./AiChatGuidance";

it("describes the guidance button on focus and dismisses it with Escape", async () => {
  renderWith({}).render(<AiChatGuidance productAnalytics />);
  const button = screen.getByRole("button", { name: "AI chat guidance" });
  fireEvent.focus(button);
  const description = await screen.findByRole("tooltip");
  expect(button).toHaveAttribute("aria-describedby", description.id);
  expect(description).toHaveTextContent(
    "We advise you to review outputs for accuracy and avoid inputting sensitive information.",
  );
  expect(description).toHaveTextContent(
    "The platform provider may analyze the content of conversations",
  );
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
});

it("opens from a tap without submitting the message", async () => {
  renderWith({}).render(<AiChatGuidance />);
  const button = screen.getByRole("button", { name: "AI chat guidance" });
  expect(button).toHaveAttribute("type", "button");
  fireEvent.pointerDown(button, { pointerType: "touch" });
  fireEvent.click(button);
  expect(await screen.findByRole("tooltip")).not.toHaveTextContent(
    "The platform provider may analyze the content of conversations",
  );
});
