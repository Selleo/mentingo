import { Module } from "@nestjs/common";

import { AiRuntimeModule } from "src/ai/ai-runtime.module";
import { BunnyStreamModule } from "src/bunny/bunnyStream.module";
import { isQueueSandboxProcess } from "src/queue/queue.constants";
import { S3Module } from "src/s3/s3.module";

import { AudioDurationBackfillCron } from "./audio-duration-backfill.cron";
import { FileController } from "./file.controller";
import { FileService } from "./file.service";
import { HostedVideoCopyService } from "./hosted-video-copy.service";
import { HostedVideoStatusCron } from "./hosted-video-status.cron";
import { HostedVideoStatusService } from "./hosted-video-status.service";
import { HostedVideoRepository } from "./hosted-video.repository";
import { ImageVariantService } from "./image-variants/image-variant.service";
import { BunnyVideoProvider } from "./providers/bunny-video.provider";
import { S3VideoProvider } from "./providers/s3-video.provider";
import { ThumbnailService } from "./thumbnail.service";
import { TranscriptController } from "./transcripts/transcript.controller";
import { TranscriptRepository } from "./transcripts/transcript.repository";
import { TranscriptService } from "./transcripts/transcript.service";
import { TranscriptWorker, TranscriptHandler } from "./transcripts/transcript.worker";
import { TusUploadService } from "./tus/tus-upload.service";
import { VideoMetadataQueueService } from "./video-metadata.queue.service";
import { VideoMetadataRepository } from "./video-metadata.repository";
import { VideoMetadataService } from "./video-metadata.service";
import { VideoMetadataWorker } from "./video-metadata.worker";
import { VideoProcessingStateService } from "./video-processing-state.service";
import { VideoUploadAuthorizationRepository } from "./video-upload-authorization.repository";
import { VideoUploadAuthorizationService } from "./video-upload-authorization.service";
import { VideoUploadNotificationGateway } from "./video-upload-notification.gateway";

@Module({
  imports: [AiRuntimeModule, S3Module, BunnyStreamModule],
  controllers: [FileController, TranscriptController],
  providers: [
    TranscriptHandler,
    TranscriptRepository,
    TranscriptService,
    HostedVideoRepository,
    HostedVideoCopyService,
    HostedVideoStatusService,
    HostedVideoStatusCron,
    FileService,
    VideoUploadAuthorizationService,
    VideoUploadAuthorizationRepository,
    ImageVariantService,
    ThumbnailService,
    BunnyVideoProvider,
    S3VideoProvider,
    TusUploadService,
    VideoProcessingStateService,
    VideoUploadNotificationGateway,
    VideoMetadataQueueService,
    VideoMetadataRepository,
    VideoMetadataService,
    AudioDurationBackfillCron,
    ...(isQueueSandboxProcess() ? [] : [VideoMetadataWorker, TranscriptWorker]),
  ],
  exports: [
    TranscriptService,
    FileService,
    ImageVariantService,
    VideoMetadataQueueService,
    HostedVideoCopyService,
    HostedVideoStatusService,
  ],
})
export class FileModule {}
