import { expect, it } from "vitest";

import { parseGallery } from "./parseGallery";

it("drops unsafe source links and keeps private fetch fields out of display data", () => {
  const image = {
    assetId: "00000000-0000-4000-8000-000000000001",
    provider: "Page",
    title: "View",
    recommended: false,
    digest: "a".repeat(64),
    landing: "https://example.org/",
  };
  expect(
    parseGallery([
      ...["http://example.org", "https://user@example.org", "invalid", "javascript:alert(1)"].map(
        (landing) => ({ ...image, landing }),
      ),
      { ...image, preview: "private", openId: "internal", similar: "old suggestion" },
    ]),
  ).toEqual([image]);
  expect(parseGallery(Array(25).fill(image))).toHaveLength(12);
});
