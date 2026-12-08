export const LESSON_ACCESS_ACTORS = {
  ENROLLED_STUDENT: "enrolledStudent",
  FREEMIUM_VISITOR: "freemiumVisitor",
  UNENROLLED_STUDENT: "unenrolledStudent",
  COURSE_ADMIN: "courseAdmin",
  OTHER_TENANT_STUDENT: "otherTenantStudent",
} as const;

export const LESSON_ACCESS_OUTCOMES = {
  OPENS_LUMA_SESSION: "opensLumaSession",
  DENIED: "denied",
} as const;

export const LESSON_ACCESS_CASES = [
  {
    behaviour: "opens a Luma voice session for a student enrolled in the course",
    actor: LESSON_ACCESS_ACTORS.ENROLLED_STUDENT,
    outcome: LESSON_ACCESS_OUTCOMES.OPENS_LUMA_SESSION,
  },
  {
    behaviour: "opens a Luma voice session for a free preview chapter without enrolment",
    actor: LESSON_ACCESS_ACTORS.FREEMIUM_VISITOR,
    outcome: LESSON_ACCESS_OUTCOMES.OPENS_LUMA_SESSION,
  },
  {
    behaviour: "opens a Luma voice session for a course administrator without enrolment",
    actor: LESSON_ACCESS_ACTORS.COURSE_ADMIN,
    outcome: LESSON_ACCESS_OUTCOMES.OPENS_LUMA_SESSION,
  },
  {
    behaviour: "denies voice to a student who is not enrolled in the course",
    actor: LESSON_ACCESS_ACTORS.UNENROLLED_STUDENT,
    outcome: LESSON_ACCESS_OUTCOMES.DENIED,
  },
  {
    behaviour: "denies voice for a lesson that belongs to another tenant",
    actor: LESSON_ACCESS_ACTORS.OTHER_TENANT_STUDENT,
    outcome: LESSON_ACCESS_OUTCOMES.DENIED,
  },
] as const;

export const VOICE_CONFIGURATION_CASES = [
  {
    behaviour: "asks Luma for the lesson's preset voice",
    lesson: { voiceMode: "preset", ttsPreset: "female", customTtsReference: null },
    expectedVoice: { preset: "female" },
  },
  {
    behaviour: "asks Luma for the lesson's custom voice",
    lesson: { voiceMode: "custom", ttsPreset: "male", customTtsReference: { en: "voice-ref-42" } },
    expectedVoice: { customTtsReference: "voice-ref-42" },
  },
  {
    behaviour: "falls back to the preset voice when the custom voice has no reference",
    lesson: { voiceMode: "custom", ttsPreset: "male", customTtsReference: null },
    expectedVoice: { preset: "male" },
  },
] as const;

export const LEARNER_SIGNALS = {
  AUDIO_CHUNK: "audioChunk",
  SPEECH_START: "speechStart",
  SPEECH_END: "speechEnd",
  TTS_TRIGGER: "ttsTrigger",
  STOP: "stop",
} as const;

export const LEARNER_CHUNK_BYTES = [1, 0, 2, 0];

export const TTS_TEXT = "Welcome back to the lesson.";

export const FORWARDED_SIGNAL_CASES = [
  {
    behaviour: "forwards learner audio chunks to Luma with whole-millisecond timestamps",
    signal: LEARNER_SIGNALS.AUDIO_CHUNK,
    lumaEvent: "audio_chunk",
    expectedPayload: { type: "audio.chunk", meta: { seq: 1, sr: 16_000, samples: 2, tsMs: 20 } },
  },
  {
    behaviour: "forwards the start of learner speech to Luma",
    signal: LEARNER_SIGNALS.SPEECH_START,
    lumaEvent: "client_speech_start",
    expectedPayload: {
      type: "client.speech.start",
      boundarySeq: 3,
      tsMs: 120,
      lastAudioSeq: 0,
    },
  },
  {
    behaviour: "forwards the end of learner speech to Luma",
    signal: LEARNER_SIGNALS.SPEECH_END,
    lumaEvent: "client_speech_end",
    expectedPayload: {
      type: "client.speech.end",
      boundarySeq: 3,
      tsMs: 120,
      lastAudioSeq: 0,
    },
  },
  {
    behaviour: "asks Luma to speak a text on the learner's request",
    signal: LEARNER_SIGNALS.TTS_TRIGGER,
    lumaEvent: "trigger_tts",
    expectedPayload: { content: TTS_TEXT },
  },
  {
    behaviour: "tells Luma when the learner stops speaking to the mentor",
    signal: LEARNER_SIGNALS.STOP,
    lumaEvent: "audio_stop",
    expectedPayload: { type: "audio.stop" },
  },
] as const;

export const RECONNECT_INTRUDERS = {
  UNKNOWN_RUN: "unknownRun",
  OTHER_LEARNER: "otherLearner",
  OTHER_TENANT_LEARNER: "otherTenantLearner",
} as const;

export const UNKNOWN_SESSION_RUN_ID = "run-that-never-started";

export const REJECTED_RECONNECT_CASES = [
  {
    behaviour: "rejects resuming a session run that does not exist",
    intruder: RECONNECT_INTRUDERS.UNKNOWN_RUN,
  },
  {
    behaviour: "rejects another learner resuming someone else's session run",
    intruder: RECONNECT_INTRUDERS.OTHER_LEARNER,
  },
  {
    behaviour: "rejects a learner from another tenant resuming the session run",
    intruder: RECONNECT_INTRUDERS.OTHER_TENANT_LEARNER,
  },
] as const;
