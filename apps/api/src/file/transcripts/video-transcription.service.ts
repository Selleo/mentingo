import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { Injectable } from "@nestjs/common";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { BunnyStreamService } from "src/bunny/bunnyStream.service";
import { EnvService } from "src/env/services/env.service";
import { S3Service } from "src/s3/s3.service";

import { getBunnyVideoId } from "../video-metadata.utils";

import { parseSpeech, PART_SECONDS } from "./transcript.utils";

import type { TranscriptTrack } from "./transcript.schema";
import type { VideoResource } from "./transcript.types";

const MAX_SECONDS = 6 * 3600;

@Injectable()
export class VideoTranscriptionService {
  constructor(
    private readonly envService: EnvService,
    private readonly bunnyStreamService: BunnyStreamService,
    private readonly s3Service: S3Service,
    private readonly aiRuntimeService: AiRuntimeService,
  ) {}

  async transcribe(video: VideoResource) {
    if (!(await this.envService.getAIConfigured()).enabled)
      throw new Error("Video transcription disabled");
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
