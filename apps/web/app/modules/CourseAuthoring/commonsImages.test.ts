import { webcrypto } from "node:crypto";

import { describe, it, expect, vi, afterEach } from "vitest";

import {
  creditedFile,
  eligibleImage,
  searchCommons,
  downloadCommons,
  wikipediaPage,
} from "./commonsImages";
import { lessonImages } from "./courseImages";

function file(metadata: Partial<Record<string, string>> = {}) {
  const fields = {
    LicenseShortName: "CC BY 4.0",
    License: "cc-by-4.0",
    LicenseUrl: "https://creativecommons.org/licenses/by/4.0",
    Artist: "<b>Author</b>",
    AttributionRequired: "true",
    Restrictions: "",
    ...metadata,
  };
  return {
    pageid: 123,
    title: "File:Figure.png",
    imagerepository: "local",
    imageinfo: [
      {
        url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Figure.png",
        sha1: "a".repeat(40),
        size: 321,
        width: 500,
        height: 300,
        mime: "image/png",
        extmetadata: Object.fromEntries(
          Object.entries(fields).map(([field, value]) => [field, { value }]),
        ),
      },
    ],
  };
}

describe("image source policy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it.each([
    ["CC0", "cc-zero", "https://creativecommons.org/publicdomain/zero/1.0"],
    ["Public domain", "pd", ""],
    ["CC BY 4.0", "cc-by-4.0", "https://creativecommons.org/licenses/by/4.0"],
  ])("renders only required attribution for %s", async (license, code, link) => {
    const required = license === "CC BY 4.0";
    const image = eligibleImage(
      file({
        LicenseShortName: license,
        License: code,
        LicenseUrl: link,
        AttributionRequired: String(required),
        Copyrighted: String(required),
      }),
    );
    if (!image) throw new Error("Missing eligible image");
    expect(image.artist).toBe("Author");
    expect(image.source).toContain("curid=123");
    const context = {
      measureText: () => ({ width: 1 }),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      fillText: vi.fn(),
    };
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => context,
      toBlob: (callback: (blob: Blob) => void) => callback(new Blob()),
    };
    vi.stubGlobal("document", { createElement: () => canvas });
    vi.stubGlobal("createImageBitmap", async () => ({ width: 500, height: 300, close: vi.fn() }));
    const imported = await creditedFile(image, new Blob());
    expect(imported.name.startsWith("CommonsBY4-123-800-300-")).toBe(required);
    if (required) {
      expect(context.fillText).toHaveBeenCalledWith("Author", 16, expect.any(Number));
      expect(context.fillText).toHaveBeenCalledWith(image.source, 16, expect.any(Number));
    } else {
      expect(context.fillText).not.toHaveBeenCalled();
      expect(canvas).toMatchObject({ width: 500, height: 300 });
    }
  });

  it("retains a plain credit and exact source", () => {
    expect(eligibleImage(file())).toMatchObject({
      artist: "Author",
      source: "https://commons.wikimedia.org/?curid=123",
      license: "CC BY 4.0",
    });
  });
  it.each([
    { License: "cc-by-sa-4.0" },
    { LicenseUrl: "https://example.org" },
    { LicenseShortName: "CC BY-NC 4.0" },
    { Artist: "" },
    { Restrictions: "personality rights" },
    { LicenseShortName: "" },
  ])("rejects incomplete or conflicting metadata %j", (metadata) => {
    expect(eligibleImage(file(metadata))).toBeUndefined();
  });
  it("accepts CC0 and explicitly classified public domain works", () => {
    expect(
      eligibleImage(
        file({
          LicenseShortName: "CC0",
          License: "cc-zero",
          LicenseUrl: "https://creativecommons.org/publicdomain/zero/1.0",
          AttributionRequired: "false",
        }),
      ),
    ).toBeDefined();
    expect(
      eligibleImage(
        file({
          LicenseShortName: "Public domain",
          License: "pd",
          LicenseUrl: "",
          Copyrighted: "False",
          AttributionRequired: "false",
        }),
      ),
    ).toBeDefined();
  });
  it("rejects a changed license before downloading pixels", async () => {
    const fetchImage = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ query: { pages: [file({ License: "cc-by-sa-4.0" })] } }),
    });
    vi.stubGlobal("fetch", fetchImage);
    const image = eligibleImage(file());
    if (!image) throw new Error("Missing test image");
    await expect(downloadCommons(image, new AbortController().signal)).rejects.toThrow(
      "rights changed",
    );
    expect(fetchImage).toHaveBeenCalledTimes(1);
  });
  it.each([
    [320, "Image changed"],
    [321, "Image changed"],
    [322, "Unexpected size"],
  ] as const)("blocks a mismatched download of %i bytes", async (length, error) => {
    vi.stubGlobal("crypto", webcrypto);
    const request = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ query: { pages: [file()] } }) })
      .mockResolvedValueOnce(new Response(new Uint8Array(length)));
    vi.stubGlobal("fetch", request);
    const image = eligibleImage(file());
    if (!image) throw new Error("Missing test image");
    await expect(downloadCommons(image, new AbortController().signal)).rejects.toThrow(error);
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("only sends article titles to supported Wikimedia endpoints", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    expect(wikipediaPage("https://pl.wikipedia.org/wiki/Test?x=3")).toBe(
      "https://pl.wikipedia.org/wiki/Test",
    );
    expect(
      await searchCommons(
        "https://en.wikipedia.org.example.org/wiki/Example",
        new AbortController().signal,
      ),
    ).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  });
  it("only lists native images once, ignoring arbitrary embedded URLs", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const url = "/api/lesson/lesson-resource/" + id;
    expect(
      lessonImages(
        `<div data-node-type="image" data-src="${url}" data-alt="Diagram"></div><img src="${url}"><img src="https://outside.example${url}"><audio src="${url}"></audio>`,
      ),
    ).toEqual([{ id, url, title: "Diagram" }]);
  });
});
