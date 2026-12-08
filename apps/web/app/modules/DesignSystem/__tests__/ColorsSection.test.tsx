import { fireEvent, screen, waitFor } from "@testing-library/react";

import { renderWith } from "~/utils/testUtils";

import { COLOR_GROUPS } from "../designSystem.colors";
import { ColorsSection } from "../sections/ColorsSection";

describe("ColorsSection", () => {
  const writeText = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    writeText.mockClear();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    document.documentElement.style.setProperty("--primary-500", "#4796fd");
  });

  afterEach(() => {
    document.documentElement.style.removeProperty("--primary-500");
  });

  it("renders a swatch for every colour token", () => {
    renderWith().render(<ColorsSection />);

    const tokenCount = COLOR_GROUPS.reduce((count, group) => count + group.tokens.length, 0);

    expect(screen.getAllByRole("listitem")).toHaveLength(tokenCount);
    expect(screen.getByRole("heading", { name: "Primary organizacji" })).toBeInTheDocument();
  });

  it("reads the live value of a token and copies it as HEX", async () => {
    renderWith().render(<ColorsSection />);

    const hexButton = await screen.findByRole("button", { name: /#4796FD/ });
    fireEvent.click(hexButton);

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("#4796FD"));
  });
});
