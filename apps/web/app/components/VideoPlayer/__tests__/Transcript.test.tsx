import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { Transcript } from "../transcripts/Transcript";

describe("Transcript", () => {
  it("keeps the original timestamp after filtering a multilingual transcript", () => {
    const seek = vi.fn();
    renderWith().render(
      <Transcript
        expanded
        time={50}
        seek={seek}
        track={{
          language: "en",
          source: "ai",
          segments: [
            { startMs: 0, endMs: 2000, text: "Hello" },
            { startMs: 49960, endMs: 54000, text: "na to, żeby pójść tam?" },
          ],
        }}
      />,
    );
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "NA TO, ŻEBY" } });
    expect(screen.queryByText("Hello")).toBeNull();
    const row = screen.getByRole("button", { name: /00:49/ });
    expect(row).toHaveAttribute("aria-current", "true");
    fireEvent.click(row);
    expect(seek).toHaveBeenCalledWith(49.96);
    fireEvent.change(search, { target: { value: "no such phrase" } });
    expect(screen.getByText("No matches")).toBeInTheDocument();
  });
});
