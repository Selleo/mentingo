import { resolveVideoCue, videoPassages } from "./video-passages";

describe("transcript search timestamps", () => {
  const quote = "we can't start yet. For the two-week workshop, can you print extra copies? Okay,";
  const [passage] = videoPassages({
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
