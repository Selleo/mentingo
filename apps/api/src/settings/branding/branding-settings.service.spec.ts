import { Test } from "@nestjs/testing";
import sharp from "sharp";

import { FileService } from "src/file/file.service";

import { GlobalSettingsUpdateService } from "../global/global-settings-update.service";
import { GlobalSettingsRepository } from "../global/global-settings.repository";
import { GlobalSettingsService } from "../global/global-settings.service";

import { BrandingSettingsService } from "./branding-settings.service";

describe("BrandingSettingsService email logo", () => {
  const logoKey = "tenant/platform-logos/variants/logo.webp";
  const getFileBuffer = jest.fn();

  const createBrandingSettingsService = async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        BrandingSettingsService,
        { provide: FileService, useValue: { getFileBuffer } },
        {
          provide: GlobalSettingsRepository,
          useValue: {
            findGlobalSettings: async () => ({
              id: "settings-id",
              settings: { platformLogoS3Key: logoKey },
            }),
          },
        },
        { provide: GlobalSettingsService, useValue: {} },
        { provide: GlobalSettingsUpdateService, useValue: {} },
      ],
    }).compile();

    return moduleRef.get(BrandingSettingsService);
  };

  beforeEach(() => {
    getFileBuffer.mockReset();
  });

  it.each(["png", "webp"] as const)(
    "returns actual PNG bytes and preserves alpha for a %s logo",
    async (format) => {
      const pixels = Buffer.from([255, 0, 0, 0, 0, 255, 0, 128, 0, 0, 255, 255]);
      getFileBuffer.mockResolvedValue(
        await sharp(pixels, { raw: { width: 3, height: 1, channels: 4 } })
          .toFormat(format)
          .toBuffer(),
      );
      const brandingSettingsService = await createBrandingSettingsService();

      const logoBuffer = await brandingSettingsService.getPlatformLogoBuffer();

      expect(getFileBuffer).toHaveBeenCalledWith(logoKey);
      expect(logoBuffer).toBeInstanceOf(Buffer);
      const logoImage = sharp(logoBuffer ?? Buffer.alloc(0));
      expect(await logoImage.metadata()).toMatchObject({ format: "png", hasAlpha: true });
      const decodedPixels = await logoImage.raw().toBuffer();
      expect([decodedPixels[3], decodedPixels[7], decodedPixels[11]]).toEqual([0, 128, 255]);
    },
  );

  it.each([null, Buffer.from("invalid image")])(
    "omits unavailable or invalid logos",
    async (storedLogo) => {
      getFileBuffer.mockResolvedValue(storedLogo);
      const brandingSettingsService = await createBrandingSettingsService();

      await expect(brandingSettingsService.getPlatformLogoBuffer()).resolves.toBeNull();
    },
  );
});
