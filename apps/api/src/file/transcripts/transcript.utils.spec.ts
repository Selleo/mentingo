import { videoPassages } from "src/global-search/video-passages";

import { parseSpeech, validTrack, transcriptKey } from "./transcript.utils";

describe("original-language video transcripts", () => {
  it("keeps the language and offsets after a split, skips silence and clips overlaps", () => {
    const track = parseSpeech(
      {
        language: "polish",
        segments: [
          { start: 0, end: 1, text: " A " },
          { start: 0.9, end: 4, text: "B" },
          { start: 6, end: 7, text: "C", no_speech_prob: 0.95 },
          { start: 47, end: 48, text: "D" },
        ],
      },
      1800000,
    );
    expect(track.language).toBe("polish");
    expect(track.segments[1]).toEqual({ startMs: 1801000, endMs: 1804000, text: "B" });
    expect(videoPassages(track)).toEqual([
      {
        cues: [
          { startMs: 1800000, offset: 0 },
          { startMs: 1801000, offset: 2 },
        ],
        content: "A B",
      },
      { cues: [{ startMs: 1847000, offset: 0 }], content: "D" },
    ]);
    expect(validTrack(track, 1900)).toBe(true);
    expect(validTrack(track, 100)).toBe(false);
  });
  it("caps the final OpenAI segment at the recording duration after an offset", () => {
    const input = { segments: [{ start: 0, end: 5.2, text: "Zacznijmy" }] };
    expect(parseSpeech(input, 1800000, 1804737).segments[0].endMs).toBe(1804737);
  });
  it("rejects empty, missing, overlapping and blank captions", () => {
    expect(() => parseSpeech({}, 0)).toThrow();
    expect(validTrack(parseSpeech({ segments: [] }, 0))).toBe(false);
    const track = parseSpeech({ segments: [{ start: 0, end: 1, text: "Test" }] }, 0);
    track.segments.push(...track.segments);
    expect(validTrack(track)).toBe(false);
    track.segments.pop();
    track.segments[0].text = " ";
    expect(validTrack(track)).toBe(false);
  });
  it("isolates object revisions and tenants", () => {
    const job = { resourceId: "resource", tenantId: "tenant", revision: "one" };
    expect(transcriptKey(job)).not.toEqual(transcriptKey({ ...job, tenantId: "other" }));
    expect(transcriptKey(job)).not.toEqual(transcriptKey({ ...job, revision: "two" }));
  });
});
