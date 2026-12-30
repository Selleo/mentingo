import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { Test } from "@nestjs/testing";
import request from "supertest";

import { AiService } from "src/ai/services/ai.service";
import { FeaturesGuard } from "src/common/guards/features.guard";
import { CourseLearningWriteInterceptor } from "src/course-repetition/course-learning-write.interceptor";
import { CourseRepetitionService } from "src/course-repetition/course-repetition.service";
import { CourseService } from "src/courses/course.service";
import { TranscriptService } from "src/file/transcripts/transcript.service";

jest.mock("../services/adminLesson.service", () => ({ AdminLessonService: class {} }));
jest.mock("../services/lesson.service", () => ({ LessonService: class {} }));

import { LessonController } from "../lesson.controller";
import { AdminLessonService } from "../services/adminLesson.service";
import { AiMentorLessonWriteService } from "../services/ai-mentor-lesson-write.service";
import { LessonService } from "../services/lesson.service";

import type { CallHandler, ExecutionContext, INestApplication } from "@nestjs/common";

describe("lesson audio multipart upload", () => {
  let app: INestApplication;
  let directory: string;
  let upload: jest.Mock;
  beforeAll(async () => {
    directory = await mkdtemp(path.join(tmpdir(), "lesson-audio-http-test-"));
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      "sine=duration=0.1",
      path.join(directory, "audio.wav"),
    ]);
    upload = jest.fn(async (_user, file: Express.Multer.File) => {
      expect(file.path).toBeUndefined();
      expect(file.buffer).toEqual(await readFile(path.join(directory, "audio.wav")));
      return { resourceId: "11111111-1111-4111-8111-111111111111" };
    });
    const module = await Test.createTestingModule({
      controllers: [LessonController],
      providers: [
        { provide: AdminLessonService, useValue: { uploadFileToLesson: upload } },
        { provide: AiMentorLessonWriteService, useValue: {} },
        { provide: LessonService, useValue: {} },
        { provide: TranscriptService, useValue: {} },
        { provide: AiService, useValue: {} },
        { provide: "DB", useValue: {} },
        { provide: CourseRepetitionService, useValue: {} },
        { provide: CourseService, useValue: {} },
      ],
    })
      .overrideInterceptor(CourseLearningWriteInterceptor)
      .useValue({ intercept: (_context: ExecutionContext, next: CallHandler) => next.handle() })
      .overrideGuard(FeaturesGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
    await rm(directory, { recursive: true, force: true });
  });

  it("accepts audio through the standard in-memory upload pipe", async () => {
    const response = await request(app.getHttpServer())
      .post("/lesson/upload-files-to-lesson")
      .field("language", "en")
      .field("title", "Podcast")
      .field("description", "Episode")
      .attach("file", path.join(directory, "audio.wav"), { contentType: "audio/x-wav" })
      .expect(201);
    expect(response.body.data.resourceId).toBe("11111111-1111-4111-8111-111111111111");
    expect(upload).toHaveBeenCalledTimes(1);
  });
});
