export const RECORDING_FORMATS = [
  { label: "mono 16 kHz", sampleRate: 16_000, channels: 1 },
  { label: "stereo 48 kHz", sampleRate: 48_000, channels: 2 },
] as const;

export const PROVIDER_OUTCOMES = {
  FAILS: "fails",
  RETURNS_NO_TEXT: "returnsNoText",
} as const;

export const EMPTY_TRANSCRIPT_CASES = [
  {
    behaviour: "finishes the recording without a transcript when the provider fails",
    providerOutcome: PROVIDER_OUTCOMES.FAILS,
  },
  {
    behaviour: "finishes the recording with an empty transcript when the provider returns nothing",
    providerOutcome: PROVIDER_OUTCOMES.RETURNS_NO_TEXT,
  },
] as const;

export const MISSING_RECORDING_STARTS = {
  NONE: "none",
  WITHOUT_METADATA: "withoutMetadata",
} as const;

export const MISSING_RECORDING_CASES = [
  {
    behaviour: "reports a missing recording when the speaker stops without starting",
    start: MISSING_RECORDING_STARTS.NONE,
  },
  {
    behaviour: "ignores a start that has no stream metadata",
    start: MISSING_RECORDING_STARTS.WITHOUT_METADATA,
  },
] as const;

export const UNSUPPORTED_VOICE_ACTION = "dictation";

export const SPOKEN_TRANSCRIPT = "Hello mentor, I am ready to start.";
