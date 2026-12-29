import { screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { renderWith } from "~/utils/testUtils";

import { ContentViewer } from "./Viever";

import type { ComponentProps } from "react";

vi.mock("~/api/queries/useThumbnail", () => ({ useThumbnail: () => ({ data: undefined }) }));
vi.mock("~/api/queries/useTranscript", () => ({
  useTranscript: (asset?: { id: string }) => ({
    data: asset && { status: "none", canGenerate: true, resourceId: asset.id },
  }),
}));
vi.mock("~/components/VideoPlayer/transcripts/TranscriptEditor", () => ({
  TranscriptEditor: ({ videoId }: { videoId: string }) => <div>transcript editor {videoId}</div>,
}));

const renderViewer = (props: ComponentProps<typeof ContentViewer>) =>
  renderWith().render(
    <MemoryRouter>
      <ContentViewer {...props} />
    </MemoryRouter>,
  );

const VIDEO_ID = "11111111-1111-4111-8111-111111111111";
const video = (sourceType: string, src: string) =>
  `<div data-node-type="video" data-source-type="${sourceType}" data-provider="self" data-src="${src}"></div>`;
const UPLOADED_VIDEO = video("internal", `/api/lesson/lesson-resource/${VIDEO_ID}`);
const EXTERNAL_VIDEO = video("external", "https://example.com/video.mp4");

describe("transcript editor under lesson videos", () => {
  it("lets authors edit the transcript of an uploaded video", async () => {
    renderViewer({ content: UPLOADED_VIDEO, editable: true, onChange: vi.fn() });
    expect(await screen.findByText(`transcript editor ${VIDEO_ID}`)).toBeInTheDocument();
  });

  it("is not offered to learners", async () => {
    renderViewer({ content: UPLOADED_VIDEO });
    await screen.findByRole("button");
    expect(screen.queryByText(/transcript editor/)).not.toBeInTheDocument();
  });

  it("is not offered for external videos", async () => {
    renderViewer({ content: EXTERNAL_VIDEO, editable: true, onChange: vi.fn() });
    await screen.findByRole("button");
    expect(screen.queryByText(/transcript editor/)).not.toBeInTheDocument();
  });
});
