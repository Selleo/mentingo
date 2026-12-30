import { randomUUID } from "node:crypto";

import {
  Injectable,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { ENTITY_TYPES, PERMISSIONS } from "@repo/shared";

import { hasPermission } from "src/common/permissions/permission.utils";
import { EnvService } from "src/env/services/env.service";
import { QueueService, QUEUE_NAMES } from "src/queue";
import { S3Service } from "src/s3/s3.service";

import {
  buildVideoMetadataJobId,
  getBunnyVideoId,
  isValidVideoDuration,
} from "../video-metadata.utils";
import { VideoUploadAuthorizationService } from "../video-upload-authorization.service";

import { CaptionTranslationService } from "./caption-translation.service";
import { TranscriptRepository } from "./transcript.repository";
import { currentTranscript, transcriptKey, translationKey, validTrack } from "./transcript.utils";

import type { TranscriptResponse, SaveTranscript, TranscriptTrack } from "./transcript.schema";
import type { VideoResource, TranscriptJob } from "./transcript.types";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class TranscriptService {
  constructor(
    private readonly transcriptRepository: TranscriptRepository,
    private readonly videoUploadAuthorizationService: VideoUploadAuthorizationService,
    private readonly s3Service: S3Service,
    private readonly queueService: QueueService,
    private readonly envService: EnvService,
    private readonly captionTranslationService: CaptionTranslationService,
  ) {}
  private async canGenerate(hasTranscript: boolean) {
    if (hasTranscript) return this.captionTranslationService.isConfigured();
    return (await this.envService.getAIConfigured()).enabled;
  }

  private async authorize(video: VideoResource, actor: CurrentUserType) {
    if (actor.tenantId !== video.tenantId) throw new ForbiddenException();
    const bindings = await this.transcriptRepository.bindings(video);
    if (
      !bindings.length &&
      actor.userId !== video.uploadedBy &&
      !hasPermission(actor.permissions, PERMISSIONS.RESOURCE_LIBRARY_MANAGE)
    )
      throw new ForbiddenException();
    for (const { entityType, entityId } of bindings) {
      if (
        entityType !== ENTITY_TYPES.LESSON &&
        entityType !== ENTITY_TYPES.ARTICLES &&
        entityType !== ENTITY_TYPES.NEWS &&
        entityType !== ENTITY_TYPES.COURSE
      )
        throw new ForbiddenException();
      await this.videoUploadAuthorizationService.assertCanUpload({ entityType, entityId }, actor);
    }
    return bindings.length > 1;
  }
  private async awaitingMetadata(video: VideoResource) {
    const bunnyId = getBunnyVideoId(video.reference);
    const queue = this.queueService.getQueue(QUEUE_NAMES.VIDEO_METADATA);
    const jobs = await Promise.all(
      (["ready", "watchdog"] as const).map((phase) =>
        queue.getJob(buildVideoMetadataJobId(video.id, phase, bunnyId)),
      ),
    );
    return jobs.some((job) => {
      if (!job || job.data.tenantId !== video.tenantId) return false;
      if (!job.finishedOn)
        return !!job.processedOn || !isValidVideoDuration(video.metadata?.durationSeconds);
      // Keep polling across the handoff from the duration transaction to the outbox.
      return (
        isValidVideoDuration(video.metadata?.durationSeconds) &&
        Date.now() - job.finishedOn < 60_000
      );
    });
  }

  async read(resourceId: string, editor?: CurrentUserType): Promise<TranscriptResponse> {
    const video = await this.transcriptRepository.video(resourceId);
    const shared = editor ? await this.authorize(video, editor) : false;
    const state = currentTranscript(video);
    const result: TranscriptResponse = {
      status: state?.status ?? "missing",
      shared,
      canGenerate: !!editor && (await this.canGenerate(state?.status === "ready")),
    };
    if (editor) {
      if (!state && result.canGenerate && (await this.awaitingMetadata(video))) {
        result.status = "waiting";
      }
      result.filename = video.metadata?.originalFilename;
      result.revision = state?.revision;
    }
    if (state?.status === "ready")
      result.track = JSON.parse(
        await this.s3Service.getFileContent(
          transcriptKey({ tenantId: video.tenantId, resourceId, revision: state.revision }),
        ),
      );
    if (state?.status === "ready" && state.translation) {
      result.translationStatus = state.translation.status;
      if (state.translation.status === "ready") {
        try {
          result.translations = JSON.parse(
            await this.s3Service.getFileContent(
              translationKey({
                tenantId: video.tenantId,
                resourceId,
                revision: state.revision,
                translationId: state.translation.jobId,
              }),
            ),
          );
        } catch {
          result.translationStatus = "failed";
        }
      }
    }
    return result;
  }
  async generate(resourceId: string, actor?: CurrentUserType, eventId?: string) {
    const video = await this.transcriptRepository.video(resourceId);
    if (actor) await this.authorize(video, actor);
    const state = currentTranscript(video);
    if (!(await this.canGenerate(state?.status === "ready"))) return;
    if (actor && !state && (await this.awaitingMetadata(video))) return;
    if (actor && state?.status === "ready") {
      if (state.translation?.status === "processing") return;
      if (
        state.translation?.status === "ready" &&
        (await this.read(resourceId)).translationStatus === "ready"
      )
        return;
      return this.queueTranslations(video, state);
    }
    if (state && (state.status !== "failed" || !actor)) return;
    const job: TranscriptJob = {
      tenantId: video.tenantId,
      resourceId,
      revision: eventId ?? randomUUID(),
    };
    const pending = {
      revision: job.revision,
      reference: video.reference,
      startedAt: Date.now(),
      status: "processing",
    } as const;
    await this.transcriptRepository.transition(video, pending);
    try {
      await this.queueService.enqueue(QUEUE_NAMES.VIDEO_TRANSCRIPT, "transcribe", job, {
        jobId: job.revision,
        delay: 2000,
        attempts: 3,
        backoff: { type: "exponential", delay: 15000 },
        removeOnComplete: true,
        removeOnFail: 50,
      });
    } catch (error) {
      await this.transcriptRepository.transition(
        { ...video, videoTranscript: pending },
        { ...pending, status: "failed" },
      );
      throw error;
    }
  }
  async save(resourceId: string, actor: CurrentUserType, input: SaveTranscript) {
    const video = await this.transcriptRepository.video(resourceId);
    await this.authorize(video, actor);
    const state = currentTranscript(video);
    if (state?.revision !== input.revision || state?.status === "processing")
      throw new ConflictException();
    if (!validTrack(input.track, video.metadata?.durationSeconds)) throw new BadRequestException();
    await this.publish(video, { ...input.track, source: "manual" });
  }
  async publish(video: VideoResource, track: TranscriptTrack) {
    const revision = randomUUID();
    const key = transcriptKey({ tenantId: video.tenantId, resourceId: video.id, revision });
    await this.s3Service.uploadFile(Buffer.from(JSON.stringify(track)), key, "application/json");
    const state = {
      revision,
      reference: video.reference,
      startedAt: Date.now(),
      status: "ready" as const,
    };
    try {
      if (await this.captionTranslationService.isConfigured())
        await this.queueTranslations(video, state);
      else await this.transcriptRepository.transition(video, state);
    } catch (error) {
      if (error instanceof ConflictException) await this.s3Service.deleteFile(key);
      throw error;
    }
  }

  private async queueTranslations(
    video: VideoResource,
    state: NonNullable<VideoResource["videoTranscript"]>,
  ) {
    const translation = {
      jobId: randomUUID(),
      startedAt: Date.now(),
      status: "processing" as const,
    };
    const pending = { ...state, translation };
    await this.transcriptRepository.transition(video, pending);
    const job: TranscriptJob = {
      tenantId: video.tenantId,
      resourceId: video.id,
      revision: state.revision,
      translationId: translation.jobId,
    };
    try {
      await this.queueService.enqueue(QUEUE_NAMES.VIDEO_TRANSCRIPT, "translate", job, {
        jobId: translation.jobId,
        attempts: 3,
        backoff: { type: "exponential", delay: 15000 },
        removeOnComplete: true,
        removeOnFail: 50,
      });
    } catch {
      await this.transcriptRepository
        .transition(
          { ...video, videoTranscript: pending },
          { ...state, translation: { ...translation, status: "failed" } },
        )
        .catch(() => undefined);
    }
  }
}
