import { Module } from "@nestjs/common";

import { AiModule } from "src/ai/ai.module";
import { BunnyStreamModule } from "src/bunny/bunnyStream.module";
import { isQueueSandboxProcess } from "src/queue/queue.constants";
import { S3Module } from "src/s3/s3.module";

import { FileModule } from "../files.module";

import { CaptionTranslationService } from "./caption-translation.service";
import { TranscriptController } from "./transcript.controller";
import { TranscriptHandler } from "./transcript.handler";
import { TranscriptRepository } from "./transcript.repository";
import { TranscriptService } from "./transcript.service";
import { TranscriptWorker } from "./transcript.worker";
import { VideoTranscriptionService } from "./video-transcription.service";

@Module({
  imports: [AiModule, FileModule, S3Module, BunnyStreamModule],
  controllers: [TranscriptController],
  providers: [
    TranscriptHandler,
    TranscriptRepository,
    TranscriptService,
    CaptionTranslationService,
    VideoTranscriptionService,
    ...(isQueueSandboxProcess() ? [] : [TranscriptWorker]),
  ],
  exports: [TranscriptService],
})
export class TranscriptModule {}
