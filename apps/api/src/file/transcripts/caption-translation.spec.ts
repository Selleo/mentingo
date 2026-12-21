import { translateCaptions } from "./caption-translation";

import type { TranscriptTrack } from "./transcript.schema";

describe("caption localization", () => {
  const tenant = "caption-test";
  const track: TranscriptTrack = {
    source: "ai",
    language: "english",
    segments: [
      { startMs: 100, endMs: 2000, text: "Cześć." },
      { startMs: 2000, endMs: 4600, text: "Ready? Tak!" },
    ],
  };
  const originalEnv = process.env;
  beforeEach(() => {
    process.env = { ...originalEnv, OPENAI_API_KEY: "fixture", VIDEO_TRANSCRIPT_TENANTS: tenant };
  });
  afterEach(() => {
    process.env = originalEnv;
  });
  it("preserves originals and timing across code switching", async () => {
    const [polish, english] = await translateCaptions(track, tenant, async () => [
      { id: 0, pl: null, en: "Hello." },
      { id: 1, pl: "Gotowi? Tak!", en: "Ready? Yes!" },
    ]);
    expect(polish.segments[0]).toEqual(track.segments[0]);
    expect(polish.segments[1]).toEqual({ ...track.segments[1], text: "Gotowi? Tak!" });
    expect(english.segments[1]).toEqual({ ...track.segments[1], text: "Ready? Yes!" });
    expect(track.segments[1].text).toBe("Ready? Tak!");
  });
  it("omits a duplicate source track", async () => {
    const translations = await translateCaptions(
      { ...track, language: "pl", segments: track.segments.slice(0, 1) },
      tenant,
      async () => [{ id: 0, pl: null, en: "Hello." }],
    );
    expect(translations.map((item) => item.language)).toEqual(["en"]);
  });
  it("rejects reordered or missing captions", async () => {
    await expect(
      translateCaptions(track, tenant, async () => [
        { id: 1, en: null, pl: "Hej" },
        { id: 0, en: "Hi", pl: null },
      ]),
    ).rejects.toThrow("Invalid caption");
    await expect(translateCaptions(track, tenant, async () => [])).rejects.toThrow(
      "Invalid caption",
    );
  });
  it("checks tenant opt-in before calling the provider", async () => {
    const provider = jest.fn();
    await expect(translateCaptions(track, "other", provider)).rejects.toThrow("disabled");
    expect(provider).not.toHaveBeenCalled();
  });
});
