import { describe, expect, it } from "vitest";

const locales = import.meta.glob<{
  default: { nativeArchive: { errors: Record<string, string> } };
}>("../../../../locales/*/translation.json", { eager: true });

describe("native archive size error translations", () => {
  it.each(Object.entries(locales))("explains size limit failures in %s", (_path, locale) => {
    const { errors } = locale.default.nativeArchive;

    expect(errors.assetTooLarge).toBeTruthy();
    expect(errors.archiveTooLarge).toBeTruthy();
  });
});
