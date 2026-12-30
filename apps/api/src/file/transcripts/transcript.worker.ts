import { Injectable, type OnModuleDestroy } from "@nestjs/common";

import { QUEUE_NAMES, QueueService } from "src/queue";
import { FailureReportingWorker } from "src/queue/failure-reporting.worker";
import { S3Service } from "src/s3/s3.service";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { CaptionTranslationService } from "./caption-translation.service";
import { TranscriptRepository } from "./transcript.repository";
import { TranscriptService } from "./transcript.service";
import { transcriptKey, translationKey, currentTranscript, validTrack } from "./transcript.utils";
import { VideoTranscriptionService } from "./video-transcription.service";

import type { TranscriptTrack } from "./transcript.schema";
import type { TranscriptJob } from "./transcript.types";
import type { Job } from "bullmq";

@Injectable()
export class TranscriptWorker implements OnModuleDestroy {
  private readonly worker: FailureReportingWorker<TranscriptJob>;
  constructor(
    private readonly queueService: QueueService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly transcriptService: TranscriptService,
    private readonly transcriptRepository: TranscriptRepository,
    private readonly videoTranscriptionService: VideoTranscriptionService,
    private readonly s3Service: S3Service,
    private readonly captionTranslationService: CaptionTranslationService,
  ) {
    this.worker = new FailureReportingWorker<TranscriptJob>(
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
        const translations = await this.captionTranslationService.translate(track);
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
      const track = await this.videoTranscriptionService.transcribe(video);
      if (!validTrack(track, video.metadata?.durationSeconds)) throw new Error("Invalid captions");
      await this.transcriptService.publish(video, track);
    } catch {
      if (job.attemptsMade + 1 >= (job.opts.attempts ?? 1))
        await this.transcriptRepository.transition(video, { ...state, status: "failed" });
      throw new Error("Video transcription failed");
    }
  }
}
