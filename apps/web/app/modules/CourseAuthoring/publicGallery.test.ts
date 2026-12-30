import { webcrypto } from "node:crypto";

import { afterEach, expect, it, vi } from "vitest";

import { ApiClient } from "~/api/api-client";

import { confirmedOriginal, needsPermission } from "./publicGallery";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const image = {
  assetId: "preview",
  importId: "original",
  provider: "Web" as const,
  title: "Example",
  landing: "https://example.org/",
  recommended: false,
  digest: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
};

it("checks the original against the displayed result without fabricating a licence", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const bytes = new TextEncoder().encode("abc");
  const download = vi
    .spyOn(ApiClient.api, "courseAuthoringControllerPreviewAuthoringAsset")
    .mockResolvedValue({
      data: { size: 3, type: "image/png", arrayBuffer: async () => bytes.buffer },
    } as never);
  const signal = new AbortController().signal;
  const file = await confirmedOriginal(image, "course", "session", signal);
  expect(download).toHaveBeenCalledWith(
    "course",
    "session",
    "original",
    { revision: 1 },
    { signal },
  );
  expect(file.name).toBe("Web-ba7816bf8f01cfea.png");
  await expect(
    confirmedOriginal({ ...image, digest: "0".repeat(64) }, "course", "session", signal),
  ).rejects.toThrow("Image changed");
});

it("does not allow a manual override of an ineligible catalogue result", async () => {
  const download = vi.spyOn(ApiClient.api, "courseAuthoringControllerPreviewAuthoringAsset");
  const result = { ...image, provider: "Openverse" as const };
  expect(needsPermission(result)).toBe(false);
  await expect(
    confirmedOriginal(result, "course", "session", new AbortController().signal),
  ).rejects.toThrow("Missing image rights");
  expect(download).not.toHaveBeenCalled();
});
