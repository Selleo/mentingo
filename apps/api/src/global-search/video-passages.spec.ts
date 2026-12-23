import { resolveVideoCue, videoPassages } from "./video-passages";

describe("transcript search timestamps", () => {
  const quote = "we can't start yet. For the two-week workshop, can you print extra copies? Okay,";
  const [, passage] = videoPassages({
    source: "ai",
    language: "en",
    segments: [
      { startMs: 0, endMs: 21000, text: "Welcome! 👋" },
      { startMs: 21420, endMs: 27770, text: quote },
      { startMs: 27770, endMs: 32000, text: "Now let's go." },
    ],
  });
  const match = {
    entityId: "00000000-0000-0000-0000-000000000001" as const,
    rank: 1,
    languages: [],
    matchedPassage: passage.content,
    matchedVideo: { resourceId: "video", startMs: 0 },
  };
  it("overlaps adjacent windows without losing a boundary phrase or duplicating the tail", () => {
    const passages = videoPassages({
      source: "ai",
      language: "en",
      segments: ["Intro", "weekly", "status update", "End"].map((text, index) => ({
        text,
        startMs: index * 8000,
        endMs: (index + 1) * 8000,
      })),
    });
    expect(passages.map(({ content }) => content)).toEqual([
      "Intro weekly",
      "weekly status update",
      "status update End",
    ]);
    expect(passages[1].cues).toEqual([
      { startMs: 8000, offset: 0 },
      { startMs: 16000, offset: 7 },
    ]);
  });

  it("keeps all cues in long recordings within the existing chunk budget", () => {
    const segments = Array.from({ length: 600 }, (_, index) => ({
      text: String(index),
      startMs: index * 10000,
      endMs: (index + 1) * 10000,
    }));
    const passages = videoPassages({ source: "ai", language: "en", segments });
    expect(passages).toHaveLength(120);
    expect(passages.map(({ content }) => content).join(" ")).toEqual(
      segments.map(({ text }) => text).join(" "),
    );
  });

  it("finds the quoted cue inside a longer embedding and omits internal offsets", () => {
    const result = resolveVideoCue({ ...match, videoCues: passage.cues }, quote);
    expect(result.matchedVideo?.startMs).toBe(21420);
    expect(result.matchedPassage).toBe(quote);
    expect(result).not.toHaveProperty("videoCues");
  });
  it("ignores punctuation and case, even across cues", () => {
    const result = resolveVideoCue({ ...match, videoCues: passage.cues }, "Extra copies okay NOW");
    expect(result.matchedVideo?.startMs).toBe(21420);
    expect(result.matchedPassage).toContain("Okay, Now");
  });
  it("preserves older hits until the video is reindexed", () => {
    expect(resolveVideoCue(match, quote)).toEqual(match);
  });
});
