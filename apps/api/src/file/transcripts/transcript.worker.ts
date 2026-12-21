import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Worker, type Job } from "bullmq";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { BunnyStreamService } from "src/bunny/bunnyStream.service";
import { resolveOpenAIKey } from "src/env/openai-api-key";
import { EnvService } from "src/env/services/env.service";
import { ResourceVideoDurationUpdatedEvent } from "src/events";
import { OutboxEventsHandler } from "src/outbox/outbox.decorators";
import { QUEUE_NAMES, QueueService } from "src/queue";
import { S3Service } from "src/s3/s3.service";
import { dbAls } from "src/storage/db/db-als.store";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { getBunnyVideoId } from "../video-metadata.utils";

import { translateCaptions } from "./caption-translation";
import { TranscriptRepository } from "./transcript.repository";
import { TranscriptService } from "./transcript.service";
import {
  parseSpeech,
  transcriptKey,
  translationKey,
  PART_SECONDS,
  currentTranscript,
  validTrack,
} from "./transcript.utils";

import type { TranscriptTrack } from "./transcript.schema";
import type { TranscriptJob, VideoResource } from "./transcript.types";
import type { OutboxDeliveryContext, OutboxEventsHandlerOf } from "src/outbox/outbox.types";

const MAX_SECONDS = 6 * 3600;

@Injectable()
@OutboxEventsHandler(ResourceVideoDurationUpdatedEvent)
export class TranscriptHandler implements OutboxEventsHandlerOf<ResourceVideoDurationUpdatedEvent> {
  constructor(
    private readonly transcriptService: TranscriptService,
    private readonly transcriptRepository: TranscriptRepository,
  ) {}
  async handleOutboxEvent(
    event: ResourceVideoDurationUpdatedEvent,
    { eventId }: OutboxDeliveryContext,
  ) {
    const tenantId = dbAls.getStore()?.tenantId;
    if (!tenantId) return;
    const { resourceId } = event.resourceVideoDurationUpdatedData;
    if (await this.transcriptRepository.isVideo(resourceId))
      await this.transcriptService.generate(resourceId, undefined, eventId);
  }
}

@Injectable()
export class TranscriptWorker implements OnModuleDestroy {
  private readonly worker: Worker<TranscriptJob>;
  constructor(
    private readonly queueService: QueueService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly transcriptService: TranscriptService,
    private readonly transcriptRepository: TranscriptRepository,
    private readonly bunnyStreamService: BunnyStreamService,
    private readonly s3Service: S3Service,
    private readonly envService: EnvService,
    private readonly aiRuntimeService: AiRuntimeService,
  ) {
    this.worker = new Worker<TranscriptJob>(
      QUEUE_NAMES.VIDEO_TRANSCRIPT,
      (job) => this.tenantDbRunnerService.runWithTenant(job.data.tenantId, () => this.process(job)),
      { connection: this.queueService.getConnection(), concurrency: 1 },
    );
  }
  async onModuleDestroy() {
    await this.worker.close();
  }
  private async process(job: Job<TranscriptJob>) {
    const video = await this.transcriptRepository.video(job.data.resourceId);
    const state = currentTranscript(video);
    if (job.data.translationId) {
      const translation = state?.translation;
      if (
        state?.status !== "ready" ||
        state.revision !== job.data.revision ||
        translation?.jobId !== job.data.translationId ||
        translation.status !== "processing"
      )
        return;
      try {
        const track: TranscriptTrack = JSON.parse(
          await this.s3Service.getFileContent(transcriptKey(job.data)),
        );
        const translations = await translateCaptions(
          track,
          await resolveOpenAIKey(this.envService),
        );
        await this.s3Service.uploadFile(
          Buffer.from(JSON.stringify(translations)),
          translationKey(job.data),
          "application/json",
        );
        await this.transcriptRepository.transition(video, {
          ...state,
          translation: { ...translation, status: "ready" },
        });
      } catch {
        if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1))
          await this.transcriptRepository.transition(video, {
            ...state,
            translation: { ...translation, status: "failed" },
          });
        throw new Error("Caption translation failed");
      }
      return;
    }
    if (state?.status !== "processing" || state.revision !== job.data.revision) return;
    try {
      if (!(await resolveOpenAIKey(this.envService))) throw new Error("Disabled");
      const track = await this.transcribe(video);
      if (!validTrack(track, video.metadata?.durationSeconds)) throw new Error("Invalid captions");
      await this.transcriptService.publish(video, track);
    } catch {
      if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1))
        await this.transcriptRepository.transition(video, { ...state, status: "failed" });
      throw new Error("Video transcription failed");
    }
  }
  private async transcribe(video: VideoResource) {
    const duration = video.metadata?.durationSeconds;
    if (!duration || duration > MAX_SECONDS) throw new Error("Unsupported duration");
    const bunnyId = getBunnyVideoId(video.reference);
    const url = bunnyId
      ? await this.bunnyStreamService.getUrl(bunnyId)
      : await this.s3Service.getSignedUrl(video.reference, 1800);
    const dir = await mkdtemp(join(tmpdir(), "mentingo-speech-"));
    try {
      await promisify(execFile)(
        "ffmpeg",
        [
          "-nostdin",
          "-v",
          "error",
          "-protocol_whitelist",
          "http,https,tcp,tls,crypto",
          "-i",
          url,
          "-map",
          "0:a:0",
          "-vn",
          "-t",
          String(MAX_SECONDS + 1),
          "-ac",
          "1",
          "-ar",
          "16000",
          "-b:a",
          "64k",
          "-f",
          "segment",
          "-segment_time",
          String(PART_SECONDS),
          "-reset_timestamps",
          "1",
          join(dir, "%04d.mp3"),
        ],
        { timeout: 900000, killSignal: "SIGKILL" },
      );
      const track: TranscriptTrack = { language: "und", segments: [], source: "ai" };
      for (const [index, name] of (await readdir(dir)).sort().entries()) {
        const audio = await readFile(join(dir, name));
        const part = parseSpeech(
          await this.aiRuntimeService.transcribeVideoPart(audio),
          index * PART_SECONDS * 1000,
          Math.round(duration * 1000),
        );
        if (!track.segments.length) track.language = part.language;
        track.segments.push(...part.segments);
      }
      return track;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
