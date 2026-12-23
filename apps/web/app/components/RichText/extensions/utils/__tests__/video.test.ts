import { VIDEO_EMBED_PROVIDERS } from "@repo/shared";
import { describe, expect, it } from "vitest";

import { getVideoEmbedAttrsFromElement, normalizeVideoEmbedAttributes } from "../video";

describe("normalizeVideoEmbedAttributes", () => {
  it("detects external provider when provider is unknown", () => {
    expect(
      normalizeVideoEmbedAttributes({
        src: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        sourceType: "external",
        provider: VIDEO_EMBED_PROVIDERS.UNKNOWN,
      }).provider,
    ).toBe(VIDEO_EMBED_PROVIDERS.YOUTUBE);
  });

  it("keeps explicit resolved provider", () => {
    expect(
      normalizeVideoEmbedAttributes({
        src: "/api/lesson/lesson-resource/11111111-1111-1111-1111-111111111111",
        sourceType: "internal",
        provider: VIDEO_EMBED_PROVIDERS.BUNNY,
      }).provider,
    ).toBe(VIDEO_EMBED_PROVIDERS.BUNNY);
  });

  it("defaults internal resources with unknown provider to self", () => {
    expect(
      normalizeVideoEmbedAttributes({
        src: "/api/lesson/lesson-resource/11111111-1111-1111-1111-111111111111",
        sourceType: "internal",
        provider: VIDEO_EMBED_PROVIDERS.UNKNOWN,
      }).provider,
    ).toBe(VIDEO_EMBED_PROVIDERS.SELF);
  });

  it.each([
    "/api/lesson/lesson-resource/11111111-1111-1111-1111-111111111111",
    "https://academy.example.com/api/news/news-resource/11111111-1111-1111-1111-111111111111",
    "https://academy.example.com/api/articles/articles-resource/11111111-1111-1111-1111-111111111111",
  ])("treats an uploaded video saved as external as internal and keeps its URL: %s", (src) => {
    expect(normalizeVideoEmbedAttributes({ src, sourceType: "external" })).toMatchObject({
      src,
      sourceType: "internal",
      provider: VIDEO_EMBED_PROVIDERS.SELF,
    });
  });
});

describe("getVideoEmbedAttrsFromElement", () => {
  const parseVideo = (src: string) => {
    const element = document.createElement("div");
    element.setAttribute("data-node-type", "video");
    element.setAttribute("data-src", src);
    return getVideoEmbedAttrsFromElement(element);
  };

  it("reads an uploaded video without a source type as internal", () => {
    const src = "/api/lesson/lesson-resource/11111111-1111-1111-1111-111111111111";

    expect(parseVideo(src)).toMatchObject({ src, sourceType: "internal" });
  });

  it("reads an embed without a source type as external", () => {
    expect(parseVideo("https://vimeo.com/123456")).toMatchObject({
      sourceType: "external",
      provider: VIDEO_EMBED_PROVIDERS.VIMEO,
    });
  });
});
