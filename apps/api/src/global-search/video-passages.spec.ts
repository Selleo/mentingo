import { resolveVideoCue, videoPassages } from "./video-passages";

describe("transcript search timestamps", () => {
  const quote =
    "and we can't stay stuck here. For my three-month project, will you send weekly stuff? Okay,";
  const [passage] = videoPassages({
    source: "ai",
    language: "en",
    segments: [
      { startMs: 0, endMs: 21000, text: "Okay, Libby. 👋" },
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
    const result = resolveVideoCue({ ...match, videoCues: passage.cues }, "Weekly stuff okay NOW");
    expect(result.matchedVideo?.startMs).toBe(21420);
    expect(result.matchedPassage).toContain("Okay, Now");
  });
  it("preserves older hits until the video is reindexed", () => {
    expect(resolveVideoCue(match, quote)).toEqual(match);
  });
});
