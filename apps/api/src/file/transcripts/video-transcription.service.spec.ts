import { execFile } from "node:child_process";

import { VIDEO_PROVIDERS } from "@repo/shared";

import { VideoTranscriptionService } from "./video-transcription.service";

import type { VideoResource } from "./transcript.types";

jest.mock("node:child_process", () => ({
  ...jest.requireActual("node:child_process"),
  execFile: jest.fn((_command: string, _args: string[], _options: unknown, done: () => void) =>
    done(),
  ),
}));

const video: VideoResource = {
  id: "resource",
  tenantId: "tenant",
  reference: "bunny-clip",
  metadata: {},
  contentType: "video/mp4",
  uploadedBy: "author",
  videoTranscript: null,
};

function setup(refreshed = { ...video, metadata: { durationSeconds: 88 } }) {
  const metadata = { process: jest.fn() };
  const repository = {
    video: jest.fn().mockResolvedValue(refreshed),
    tenantOrigin: jest.fn().mockResolvedValue("https://school.example"),
  };
  const services = [
    { getAIConfigured: async () => ({ enabled: true }) },
    { getUrl: async () => "https://cdn.example/playlist.m3u8" },
    { getSignedUrl: async () => "https://storage.example/file.mp4" },
    {},
    metadata,
    repository,
  ] as unknown as ConstructorParameters<typeof VideoTranscriptionService>;
  return { service: new VideoTranscriptionService(...services), metadata, repository };
}

describe("caption audio extraction", () => {
  beforeEach(() => jest.clearAllMocks());

  it("resolves missing duration before opening a Bunny playlist with the tenant origin", async () => {
    const { service, metadata } = setup();
    await service.transcribe(video);
    expect(metadata.process).toHaveBeenCalledWith({
      resourceId: video.id,
      tenantId: video.tenantId,
      provider: VIDEO_PROVIDERS.BUNNY,
    });
    const args = jest.mocked(execFile).mock.calls[0][1] as string[];
    expect(args.slice(args.indexOf("-referer"), args.indexOf("-map"))).toEqual([
      "-referer",
      "https://school.example/",
      "-headers",
      "Origin: https://school.example\r\n",
      "-i",
      "https://cdn.example/playlist.m3u8",
    ]);
  });

  it("rejects a replaced source before extracting audio", async () => {
    const { service } = setup({
      ...video,
      reference: "bunny-other",
      metadata: { durationSeconds: 88 },
    });
    await expect(service.transcribe(video)).rejects.toThrow("Video source changed");
    expect(execFile).not.toHaveBeenCalled();
  });

  it("keeps tenant headers off S3 requests", async () => {
    const { service, metadata, repository } = setup();
    await service.transcribe({
      ...video,
      reference: "file.mp4",
      metadata: { durationSeconds: 88 },
    });
    expect(metadata.process).not.toHaveBeenCalled();
    expect(repository.tenantOrigin).not.toHaveBeenCalled();
    const args = jest.mocked(execFile).mock.calls[0][1];
    expect(args).toContain("https://storage.example/file.mp4");
    expect(args).not.toContain("-referer");
    expect(args).not.toContain("-headers");
  });
});
