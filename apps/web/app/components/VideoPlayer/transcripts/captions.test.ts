import { describe, it, expect } from "vitest";

import {
  captionChoices,
  videoAsset,
  parseSubtitles,
  captionLabel,
  toVtt,
  timeLabel,
} from "./captions";
describe("Video captions", () => {
  it("keeps the original and both language tracks distinct when the audio changes language", () => {
    const track = parseSubtitles("00:01.000 --> 00:02.000\nReady? Tak!", "english");
    const options = captionChoices(
      track,
      [
        { ...track, language: "pl", source: "ai" },
        { ...track, language: "en", source: "ai" },
      ],
      "en",
      "Original",
    );
    expect(options.map((choice) => choice.label)).toEqual([
      "Original",
      "Polish (AI)",
      "English (AI)",
    ]);
    expect(options.map((choice) => choice.code)).toEqual(["mul", "pl", "en"]);
  });
  it("converts SRT to a safe VTT track and preserves the original language", () => {
    const track = parseSubtitles("1\r\n01:02:03,456 --> 01:02:04,987\r\nTekst & treść", "polish");
    expect(captionLabel(track, "pl")).toBe("Polski");
    expect(timeLabel(track.segments[0].startMs)).toBe("01:02:03");
    expect(toVtt(track)).toContain("01:02:03.456 --> 01:02:04.987\nTekst &amp; treść");
    expect(parseSubtitles(toVtt(track), "polish")).toEqual(track);
  });
  it("does not interpret cue markup or injected timestamps in corrections", () => {
    const track = parseSubtitles("WEBVTT\n\n00:01.000 --> 00:02.000\nTest", "en");
    track.segments[0].text = "<b>hello</b>\n\n00:02.000 --> 00:03.000";
    expect(toVtt(track)).toContain("&lt;b&gt;hello&lt;/b&gt; 00:02.000 --&gt; 00:03.000");
  });
  it("rejects overlapping or empty tracks", () => {
    expect(() => parseSubtitles("WEBVTT", "pl")).toThrow();
    expect(() =>
      parseSubtitles("00:01.000 --> 00:04.000\nA\n\n00:02.000 --> 00:03.000\nB", "pl"),
    ).toThrow();
  });
  it("selects only the internal resource endpoints", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    for (const scope of ["lesson", "news", "articles"])
      expect(videoAsset(`/api/${scope}/${scope}-resource/${id}`)).toEqual({ scope, id });
    expect(videoAsset("https://example.com/movie.mp4")).toBeUndefined();
  });
});
