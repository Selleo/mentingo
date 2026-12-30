import { VIDEO_EMBED_PROVIDERS } from "@repo/shared";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { TranscriptEditor } from "../transcripts/TranscriptEditor";

import type { Captions } from "../transcripts/captions.types";

const save = vi.hoisted(() => vi.fn());
vi.mock("~/api/mutations/useSaveVideoTranscript", () => ({
  useSaveVideoTranscript: () => ({ mutate: save, reset: vi.fn(), isPending: false }),
}));

vi.mock("../VideoPlayer", () => ({
  VideoPlayer: ({
    translations,
    onPreviewCaptionChange,
    previewCaptionKey,
  }: {
    translations?: Captions[];
    onPreviewCaptionChange: (key: string) => void;
    previewCaptionKey: string;
  }) => (
    <button type="button" onClick={() => onPreviewCaptionChange("pl")}>
      {translations?.map((track) => track.language).join(",")} ({previewCaptionKey})
    </button>
  ),
}));

const props = { videoId: "video", src: "/file.mp4", provider: VIDEO_EMBED_PROVIDERS.SELF };
const track: Captions = {
  source: "ai",
  language: "english",
  segments: [{ startMs: 0, endMs: 2000, text: "Hello" }],
};
const base = { shared: false, canGenerate: true, revision: "current" };

describe("TranscriptEditor", () => {
  it("shows upload progress without a manual start and keeps imports available without AI", () => {
    const view = renderWith({ withQuery: true }).render(
      <TranscriptEditor {...props} data={{ ...base, status: "waiting" }} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Waiting for video processing");
    expect(screen.queryByRole("button", { name: "Generate captions" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import VTT or SRT" })).toBeEnabled();
    view.rerender(<TranscriptEditor {...props} data={{ ...base, status: "processing" }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Generating captions");
    view.rerender(
      <TranscriptEditor {...props} data={{ ...base, status: "missing", canGenerate: false }} />,
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import VTT or SRT" })).toBeEnabled();
  });

  it("announces generation and translation while keeping the original visible during translation", () => {
    const view = renderWith({ withQuery: true }).render(
      <TranscriptEditor {...props} data={{ ...base, status: "processing" }} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Generating captions");
    expect(screen.getByRole("status")).toHaveClass("loading-text-shimmer");
    expect(screen.getByRole("status").querySelector("svg")).toBeNull();
    view.rerender(
      <TranscriptEditor
        {...props}
        data={{ ...base, status: "ready", track, translationStatus: "processing" }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Translating captions");
    expect(screen.getByText("English (AI)")).toBeInTheDocument();
  });

  it("preserves current captions until an imported file is explicitly applied", async () => {
    const { container } = renderWith({ withQuery: true }).render(
      <TranscriptEditor {...props} data={{ ...base, status: "ready", track }} />,
    );
    const input = container.querySelector("input[type=file]");
    if (!input) throw new Error("Missing file input");
    const select = (contents: string) =>
      fireEvent.change(input, {
        target: { files: [{ size: contents.length, text: async () => contents }] },
      });
    fireEvent.change(input, { target: { files: [] } });
    select("invalid");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("English (AI)")).toBeInTheDocument();
    const subtitles = "WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nNew captions";
    select(subtitles);
    expect(await screen.findByDisplayValue("New captions")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Current captions" }));
    expect(screen.getByDisplayValue("Hello")).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Replace captions" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("English (AI)")).toBeInTheDocument();
    select(subtitles);
    const replace = await screen.findByRole("button", { name: "Replace captions" });
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(replace);
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.calls[0][0]).toMatchObject({
      revision: "current",
      track: { segments: [{ text: "New captions" }] },
    });
  });

  it("offers translated tracks in the editor player and follows its selection", async () => {
    const translations = [
      { ...track, language: "pl", segments: [{ ...track.segments[0], text: "Cześć" }] },
    ];
    renderWith({ withQuery: true }).render(
      <TranscriptEditor
        {...props}
        data={{ ...base, status: "ready", track, translations, translationStatus: "ready" }}
      />,
    );
    expect(screen.getByText(/English .*Polish/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Edit captions/i }));
    fireEvent.click(await screen.findByRole("button", { name: "pl (original)" }));
    expect(screen.getByRole("button", { name: "pl (pl)" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("Cześć")).toHaveAttribute("readonly");
  });
});
