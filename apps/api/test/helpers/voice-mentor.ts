import { LUMA_SOCKET_EMIT_EVENTS } from "@mentingo/luma-sdk";
import { LESSON_TYPES, VOICE_ACTION, VOICE_SOCKET_EVENT } from "@repo/shared";
import { and, eq } from "drizzle-orm";

import { aiMentorThreads } from "src/storage/schema";

import { createAiMentorLessonFactory } from "../factory/ai-mentor-lesson.factory";
import { createChapterFactory } from "../factory/chapter.factory";
import { createCourseFactory } from "../factory/course.factory";
import { createLessonFactory } from "../factory/lesson.factory";

import type { FakeLumaVoice } from "./fake-luma-voice";
import type { VoiceSocket } from "./voice-sockets";
import type { LocalizedText } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";

const PROVIDER_ENVIRONMENT_KEYS = [
  "LUMA_BASE_URL",
  "LUMA_API_KEY",
  "OPENAI_API_KEY",
  "LANGFUSE_PUBLIC_KEY",
  "LANGFUSE_SECRET_KEY",
] as const;

export type VoiceMentorLessonOptions = {
  freemium?: boolean;
  voiceMode?: string;
  ttsPreset?: string;
  customTtsReference?: LocalizedText | null;
};

/**
 * Points the API at the fake Luma voice service and blanks the other AI provider credentials,
 * so a local `.env` can never route a test to a real provider. Call it before the app is created
 * and call the returned function after it is closed.
 */
export function useFakeLumaEnvironment(fakeLuma: FakeLumaVoice) {
  const previousValues = PROVIDER_ENVIRONMENT_KEYS.map((key) => [key, process.env[key]] as const);

  for (const key of PROVIDER_ENVIRONMENT_KEYS) process.env[key] = "";
  process.env.LUMA_BASE_URL = fakeLuma.baseURL;
  process.env.LUMA_API_KEY = fakeLuma.apiKey;

  return () => {
    for (const [key, value] of previousValues) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

/** Seeds an AI mentor lesson inside a published course with its own chapter. */
export async function arrangeVoiceMentorLesson(
  db: DatabasePg,
  options: VoiceMentorLessonOptions = {},
) {
  const course = await createCourseFactory(db).create();
  const chapter = await createChapterFactory(db).create({
    courseId: course.id,
    isFreemium: options.freemium ?? false,
  });
  const lesson = await createLessonFactory(db).create({
    chapterId: chapter.id,
    type: LESSON_TYPES.AI_MENTOR,
  });
  const aiMentorLesson = await createAiMentorLessonFactory(db).create({
    lessonId: lesson.id,
    ...(options.voiceMode ? { voiceMode: options.voiceMode } : {}),
    ...(options.ttsPreset ? { ttsPreset: options.ttsPreset } : {}),
    ...(options.customTtsReference ? { customTtsReference: options.customTtsReference } : {}),
  });

  return { courseId: course.id, lessonId: lesson.id, aiMentorLessonId: aiMentorLesson.id };
}

export const startVoiceMentor = (socket: VoiceSocket, lessonId: UUIDType) =>
  socket.send(VOICE_SOCKET_EVENT.START_AUDIO, {
    voiceAction: VOICE_ACTION.VOICE_MENTOR,
    lessonId,
    meta: { sr: 16_000, channels: 1, format: "pcm_s16le" },
  });

/** Starts a voice mentor session and lets Luma confirm it under `sessionRunId`. */
export async function arrangeStartedVoiceMentor(
  socket: VoiceSocket,
  fakeLuma: FakeLumaVoice,
  lessonId: UUIDType,
  sessionRunId: string,
) {
  startVoiceMentor(socket, lessonId);
  await fakeLuma.waitForMessage(socket.sessionId, LUMA_SOCKET_EMIT_EVENTS.START_AUDIO);
  await fakeLuma.confirmAudioStarted(socket.sessionId, sessionRunId);
  await socket.waitForMessage(VOICE_SOCKET_EVENT.AUDIO_STARTED);
}

export const findVoiceMentorThreads = (
  db: DatabasePg,
  userId: UUIDType,
  aiMentorLessonId: UUIDType,
) =>
  db
    .select({ id: aiMentorThreads.id, status: aiMentorThreads.status })
    .from(aiMentorThreads)
    .where(
      and(
        eq(aiMentorThreads.userId, userId),
        eq(aiMentorThreads.aiMentorLessonId, aiMentorLessonId),
      ),
    );
