import { ConflictException, ForbiddenException } from "@nestjs/common";
import { ENTITY_TYPES } from "@repo/shared";

import { EnvService } from "src/env/services/env.service";

import { TranscriptService } from "./transcript.service";

import type { TranscriptTrack } from "./transcript.schema";
import type { VideoResource } from "./transcript.types";
import type { CurrentUserType } from "src/common/types/current-user.type";

const actor: CurrentUserType = {
  userId: "owner",
  tenantId: "tenant",
  email: "author@example.test",
  permissions: [],
  roleSlugs: [],
};
const track: TranscriptTrack = {
  language: "pl",
  source: "ai",
  segments: [{ startMs: 0, endMs: 500, text: "Test" }],
};

function fixture(storedKey?: string, lumaTranslation = false) {
  const video: VideoResource = {
    tenantId: actor.tenantId,
    id: "resource",
    uploadedBy: actor.userId,
    reference: "movie.mp4",
    contentType: "video/mp4",
    metadata: { durationSeconds: 30 },
    videoTranscript: null,
  };
  const bindings = jest.fn().mockResolvedValue([]);
  const transition = jest.fn().mockResolvedValue(undefined);
  const assertCanUpload = jest.fn();
  const uploadFile = jest.fn();
  const enqueue = jest.fn();
  type Dependencies = ConstructorParameters<typeof TranscriptService>;
  const service = new TranscriptService(
    { video: async () => video, bindings, transition } as unknown as Dependencies[0],
    { assertCanUpload } as unknown as Dependencies[1],
    { uploadFile } as unknown as Dependencies[2],
    { enqueue } as unknown as Dependencies[3],
    {
      getAIConfigured: EnvService.prototype.getAIConfigured,
      getEnv: jest.fn().mockResolvedValue({ value: storedKey }),
    } as unknown as Dependencies[4],
    {
      isConfigured: async () => lumaTranslation || !!storedKey || !!process.env.OPENAI_API_KEY,
    } as unknown as Dependencies[5],
  );
  return { service, video, bindings, transition, assertCanUpload, uploadFile, enqueue };
}

describe("shared video caption ownership", () => {
  const originalEnv = process.env;
  beforeEach(() => {
    process.env = { ...originalEnv, OPENAI_API_KEY: "" };
  });
  afterEach(() => {
    process.env = originalEnv;
  });
  it("uses a stored key with no server key and never queues credentials", async () => {
    const { service, video, enqueue } = fixture("tenant-secret");
    await service.generate(video.id);
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(enqueue.mock.calls)).not.toContain("tenant-secret");
  });
  it("leaves automatic speech disabled when neither key exists", async () => {
    const { service, video, enqueue, transition } = fixture();
    await service.generate(video.id);
    expect(enqueue).not.toHaveBeenCalled();
    expect(transition).not.toHaveBeenCalled();
  });
  it("queues translation of imported captions with Luma alone but skips speech", async () => {
    const { service, video, enqueue } = fixture(undefined, true);
    await service.generate(video.id);
    expect(enqueue).not.toHaveBeenCalled();
    await service.save(video.id, actor, { track });
    expect(enqueue).toHaveBeenCalledTimes(1);
    expect(enqueue.mock.calls[0][1]).toBe("translate");
  });
  it("denies edits when one parent is outside the author's scope", async () => {
    const { service, bindings, assertCanUpload, uploadFile } = fixture();
    bindings.mockResolvedValue([
      { entityType: ENTITY_TYPES.LESSON, entityId: "first" },
      { entityType: ENTITY_TYPES.NEWS, entityId: "second" },
    ]);
    assertCanUpload
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new ForbiddenException());
    await expect(service.save("resource", actor, { track })).rejects.toThrow(ForbiddenException);
    expect(uploadFile).not.toHaveBeenCalled();
  });
  it("rejects foreign tenants before inspecting linked entities", async () => {
    const { service, bindings } = fixture();
    await expect(
      service.save("resource", { ...actor, tenantId: "other" }, { track }),
    ).rejects.toThrow(ForbiddenException);
    expect(bindings).not.toHaveBeenCalled();
  });
  it("does not overwrite a newer revision", async () => {
    const { service, video, uploadFile } = fixture();
    video.videoTranscript = {
      revision: "current",
      status: "ready",
      startedAt: Date.now(),
      reference: video.reference,
    };
    await expect(service.save("resource", actor, { track, revision: "stale" })).rejects.toThrow(
      ConflictException,
    );
    expect(uploadFile).not.toHaveBeenCalled();
  });
  it("publishes manual corrections to a unique tenant-scoped key without AI", async () => {
    const { service, uploadFile, transition, enqueue } = fixture();
    await service.save("resource", actor, { track });
    const [bytes, key] = uploadFile.mock.calls[0];
    expect(JSON.parse(bytes.toString())).toEqual({ ...track, source: "manual" });
    expect(key).toBe(
      "video-transcripts/tenant/resource/" + transition.mock.calls[0][1].revision + ".json",
    );
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe("caption translation jobs", () => {
  const originalEnv = process.env;
  beforeEach(() => {
    process.env = {
      ...originalEnv,
      OPENAI_API_KEY: "fixture",
    };
  });
  afterEach(() => {
    process.env = originalEnv;
  });
  it("reuses the event ID for both the claim and queued job on outbox redelivery", async () => {
    const { service, video, transition, enqueue } = fixture();
    const eventId = "10d57026-815f-4aff-b949-219aa95ae191";
    // A rolled-back dispatcher transaction can leave a job in Redis without a persisted claim.
    await service.generate(video.id, undefined, eventId);
    await service.generate(video.id, undefined, eventId);
    for (const [, state] of transition.mock.calls) expect(state.revision).toBe(eventId);
    expect(enqueue).toHaveBeenCalledTimes(2);
    for (const [, , job, options] of enqueue.mock.calls) {
      expect(options.jobId).toBe(eventId);
      expect(job.revision).toBe(eventId);
    }
  });
  it("allows an immediate retry after failing to enqueue speech recognition", async () => {
    const { service, video, transition, enqueue } = fixture();
    enqueue.mockRejectedValueOnce(new Error("queue down"));
    await expect(service.generate(video.id, actor)).rejects.toThrow("queue down");
    const pending = transition.mock.calls[0][1];
    expect(transition.mock.calls[1]).toEqual([
      { ...video, videoTranscript: pending },
      { ...pending, status: "failed" },
    ]);
    video.videoTranscript = transition.mock.calls[1][1];
    await service.generate(video.id, actor);
    expect(enqueue).toHaveBeenCalledTimes(2);
    expect(transition.mock.calls[2][1].revision).not.toBe(pending.revision);
  });
  it("translates a new source revision without transcribing the recording again", async () => {
    const { service, transition, enqueue } = fixture();
    await service.save("resource", actor, { track });
    const state = transition.mock.calls[0][1];
    expect(state.status).toEqual("ready");
    expect(state.translation.status).toEqual("processing");
    expect(enqueue).toHaveBeenCalledWith(
      expect.anything(),
      "translate",
      {
        resourceId: "resource",
        tenantId: actor.tenantId,
        revision: state.revision,
        translationId: state.translation.jobId,
      },
      expect.objectContaining({ jobId: state.translation.jobId }),
    );
  });
  it("keeps the original ready if the queue fails and permits a retry", async () => {
    const { service, video, transition, enqueue } = fixture();
    enqueue.mockRejectedValueOnce(new Error("queue down"));
    await service.publish(video, track);
    const failed = transition.mock.calls[1][1];
    expect(failed.status).toBe("ready");
    expect(failed.translation.status).toBe("failed");
    video.videoTranscript = failed;
    await service.generate(video.id, actor);
    const retry = transition.mock.calls[2][1];
    expect(retry.revision).toBe(failed.revision);
    expect(retry.translation.jobId).not.toBe(failed.translation.jobId);
  });
});
