import type { createUIMessageStream, streamText } from "ai";
import type { AiRuntimeSource } from "src/ai/ai-runtime.types";
import type { UUIDType } from "src/common";

export type AiStreamMessageInput = {
  threadId: UUIDType;
  content: string;
  id?: UUIDType;
  lessonId?: UUIDType;
  voiceSessionId?: string;
  voiceTurnId?: string;
  voiceTurnWasInterrupted?: boolean;
  voiceProactiveCut?: AiVoiceProactiveCut;
  voiceDeliveryContext?: AiVoiceDeliveryContext;
  abortSignal?: AbortSignal;
};

/** Internal cause for this voice request only. Never accepted from a learner. */
export type AiVoiceProactiveCut = {
  action: "redirect" | "move";
  scope: "month" | "seats";
};

export type AiVoiceDeliveryContext = {
  elapsedMs: number;
  speechMs: number;
  pauseCount: number;
  longestPauseMs: number;
  averagePauseMs: number | null;
  segmentCount: number;
  wordCount: number;
  wordsPerMinute: number | null;
  timingPrecision: string;
};

export type AiStreamTextResult = ReturnType<typeof streamText>;

/** Voice streams decode incremental sentence text; text retains the UI SDK result. */
export type AiCoreMentorStreamResult = {
  textStream: AsyncIterable<string>;
  coreStream?: AiStreamTextResult;
};

export type AiUiMessageStream = ReturnType<typeof createUIMessageStream>;

export type AiTranscriptionResult = {
  text: string;
};

export type AiMentorChatStreamResult = {
  source: AiRuntimeSource;
  textStream: AsyncIterable<string>;
  coreStream?: AiStreamTextResult;
};
