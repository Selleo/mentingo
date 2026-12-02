import { Injectable, NotFoundException } from "@nestjs/common";
import sharp from "sharp";

import { CORS_ORIGIN } from "src/auth/consts";
import { FileService } from "src/file/file.service";
import {
  IMAGE_RESIZE_MODES,
  IMAGE_VARIANT_DEFINITIONS,
  PWA_ICON_IMAGE_QUALITY,
  PWA_ICON_IMAGE_VARIANT_DEFINITIONS,
} from "src/file/image-variants/image-variant.constants";
import { FILE_DELIVERY_TYPE } from "src/file/types/file-delivery.type";
import { streamFileToResponse } from "src/file/utils/streamFileToResponse";

import {
  SETTINGS_IMAGE_ASSET,
  SETTINGS_IMAGE_NOT_FOUND_MESSAGE,
  SETTINGS_IMAGE_UPLOAD_FOLDERS,
  STATIC_SETTINGS_IMAGE_CACHE_CONTROL,
} from "../constants/settings-image.constants";
import { GlobalSettingsUpdateService } from "../global/global-settings-update.service";
import { GlobalSettingsRepository } from "../global/global-settings.repository";
import { GlobalSettingsService } from "../global/global-settings.service";
import { parseGlobalSettings } from "../utils/global-settings.utils";
import {
  buildSettingsImageUrl,
  getRequestedImageQuality,
  getSettingsImageKey,
  isCachedCopyCurrent,
} from "../utils/settings-image.utils";
import { setSettingsValue } from "../utils/settings-sql.utils";

import type { PwaManifest } from "../schemas/pwa-manifest.schema";
import type { GlobalSettingsJSONContentSchema } from "../schemas/settings.schema";
import type { SettingsImageAssetType } from "../types/global-settings.types";
import type { Request, Response } from "express";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { LoginBackgroundResponseBody } from "src/settings/schemas/login-background.schema";

type SettingsImageUpload = {
  settingKey: keyof GlobalSettingsJSONContentSchema;
  folder: (typeof SETTINGS_IMAGE_UPLOAD_FOLDERS)[keyof typeof SETTINGS_IMAGE_UPLOAD_FOLDERS];
  file: Express.Multer.File | null | undefined;
  actor?: CurrentUserType;
  uploadOptions?: Parameters<FileService["uploadFile"]>[3];
};

const DEFAULT_EMAIL_PRIMARY_COLOR = "#4596FD";

@Injectable()
export class BrandingSettingsService {
  constructor(
    private readonly fileService: FileService,
    private readonly globalSettingsRepository: GlobalSettingsRepository,
    private readonly globalSettingsService: GlobalSettingsService,
    private readonly globalSettingsUpdateService: GlobalSettingsUpdateService,
  ) {}

  async uploadPlatformLogo(file: Express.Multer.File | null | undefined, actor?: CurrentUserType) {
    await this.replaceSettingsImage({
      settingKey: "platformLogoS3Key",
      folder: SETTINGS_IMAGE_UPLOAD_FOLDERS.PLATFORM_LOGO,
      file,
      actor,
    });
  }

  async uploadPlatformSimpleLogo(
    file: Express.Multer.File | null | undefined,
    actor?: CurrentUserType,
  ) {
    await this.replaceSettingsImage({
      settingKey: "platformSimpleLogoS3Key",
      folder: SETTINGS_IMAGE_UPLOAD_FOLDERS.PLATFORM_SIMPLE_LOGO,
      file,
      actor,
      uploadOptions: {
        variantDefinitions: [...IMAGE_VARIANT_DEFINITIONS, ...PWA_ICON_IMAGE_VARIANT_DEFINITIONS],
        resizeMode: IMAGE_RESIZE_MODES.COVER_SQUARE,
      },
    });
  }

  async uploadLoginBackgroundImage(
    file: Express.Multer.File | null | undefined,
    actor?: CurrentUserType,
  ) {
    await this.replaceSettingsImage({
      settingKey: "loginBackgroundImageS3Key",
      folder: SETTINGS_IMAGE_UPLOAD_FOLDERS.LOGIN_BACKGROUND,
      file,
      actor,
    });
  }

  async updateCertificateBackground(file: Express.Multer.File | null, actor?: CurrentUserType) {
    return this.replaceSettingsImage({
      settingKey: "certificateBackgroundImage",
      folder: SETTINGS_IMAGE_UPLOAD_FOLDERS.CERTIFICATE_BACKGROUND,
      file,
      actor,
    });
  }

  async getPlatformLogoUrl(): Promise<string | null> {
    return this.getSettingsImageUrl(SETTINGS_IMAGE_ASSET.PLATFORM_LOGO);
  }

  async getPlatformSimpleLogoUrl(): Promise<string | null> {
    return this.getSettingsImageUrl(SETTINGS_IMAGE_ASSET.PLATFORM_SIMPLE_LOGO);
  }

  async getLoginBackgroundImageUrl(): Promise<LoginBackgroundResponseBody> {
    return { url: await this.getSettingsImageUrl(SETTINGS_IMAGE_ASSET.LOGIN_BACKGROUND) };
  }

  async streamSettingsImageByAssetType(
    request: Request,
    response: Response,
    assetType: SettingsImageAssetType,
  ): Promise<void> {
    const { settings } = await this.globalSettingsService.getGlobalSettingsRecord();
    const fileKey = getSettingsImageKey(assetType, settings);

    if (!fileKey) throw new NotFoundException(SETTINGS_IMAGE_NOT_FOUND_MESSAGE);

    const file = await this.fileService.getFileDelivery(fileKey, request.headers.range, {
      quality: getRequestedImageQuality(request),
    });

    response.setHeader("Cache-Control", STATIC_SETTINGS_IMAGE_CACHE_CONTROL);

    if (file.type === FILE_DELIVERY_TYPE.REDIRECT) {
      response.redirect(file.url);
      return;
    }

    if (isCachedCopyCurrent(request, file.etag, file.lastModified)) {
      if (file.etag) response.setHeader("ETag", file.etag);
      if (file.lastModified) response.setHeader("Last-Modified", file.lastModified.toUTCString());

      response.status(304).end();
      return;
    }

    streamFileToResponse(response, file);
  }

  async getPwaManifest(): Promise<PwaManifest> {
    const { settings } = await this.globalSettingsService.getGlobalSettingsRecord();
    const parsedSettings = parseGlobalSettings(settings);
    const companyName =
      parsedSettings.companyInformation?.companyShortName ||
      parsedSettings.companyInformation?.companyName ||
      "Mentingo";
    const shortName = parsedSettings.companyInformation?.companyShortName || companyName;
    const simpleLogoUrl = buildSettingsImageUrl(
      SETTINGS_IMAGE_ASSET.PLATFORM_SIMPLE_LOGO,
      parsedSettings.platformSimpleLogoS3Key,
    );

    const icons = simpleLogoUrl
      ? ([192, 512] as const).map((size) => ({
          src: `${simpleLogoUrl}&quality=${PWA_ICON_IMAGE_QUALITY[`ICON_${size}`]}`,
          sizes: `${size}x${size}`,
          type: "image/webp",
        }))
      : [{ src: "/app-signet.svg", sizes: "any", type: "image/svg+xml" }];

    return {
      name: `${companyName} LMS`,
      short_name: `${shortName} LMS`,
      theme_color: parsedSettings.primaryColor || "#3f58b6",
      background_color: parsedSettings.contrastColor || "#fcfcfc",
      display: "standalone",
      orientation: "portrait",
      start_url: "/",
      scope: "/",
      icons,
    };
  }

  /** The tenant logo as PNG for email attachments, or `null` when it cannot be loaded. */
  async getPlatformLogoBuffer(): Promise<Buffer | null> {
    const globalSettingsRecord = await this.globalSettingsRepository.findGlobalSettings();
    const logoUrl =
      globalSettingsRecord?.settings.platformLogoS3Key ??
      `${CORS_ORIGIN}/app/assets/svgs/app-logo.svg`;

    try {
      const buffer = await this.fileService.getFileBuffer(logoUrl);
      if (!buffer) return null;

      return await sharp(buffer).png().toBuffer();
    } catch {
      return null;
    }
  }

  /** The email header decoration tinted with the tenant's primary color, or `null` on failure. */
  async getEmailBorderCircleBuffer(): Promise<Buffer | null> {
    const borderCircleSvg = await this.fetchEmailBorderCircleSvg();
    if (!borderCircleSvg) return null;

    const globalSettingsRecord = await this.globalSettingsRepository.findGlobalSettings();
    const primaryColor = globalSettingsRecord?.settings.primaryColor || DEFAULT_EMAIL_PRIMARY_COLOR;

    try {
      return await sharp(Buffer.from(borderCircleSvg.replace(/currentColor/g, primaryColor)), {
        density: 300,
      })
        .resize(230, 119, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toBuffer();
    } catch {
      return null;
    }
  }

  private async fetchEmailBorderCircleSvg(): Promise<string | null> {
    try {
      const borderCircleResponse = await fetch(
        `${CORS_ORIGIN}/app/assets/svgs/app-email-border-circle.svg`,
      );

      return borderCircleResponse.ok ? await borderCircleResponse.text() : null;
    } catch {
      return null;
    }
  }

  private async getSettingsImageUrl(assetType: SettingsImageAssetType) {
    const { settings } = await this.globalSettingsService.getGlobalSettingsRecord();

    return buildSettingsImageUrl(assetType, getSettingsImageKey(assetType, settings));
  }

  /** Uploads `file` and points the setting at it, or clears the setting when no file is given. */
  private async replaceSettingsImage({
    settingKey,
    folder,
    file,
    actor,
    uploadOptions,
  }: SettingsImageUpload): Promise<GlobalSettingsJSONContentSchema> {
    const previousRecord = await this.globalSettingsService.getGlobalSettingsRecord();
    const uploadedFileKey = file
      ? (await this.fileService.uploadFile(file, folder, actor?.tenantId, uploadOptions)).fileKey
      : null;

    const { settings } = await this.globalSettingsUpdateService.updateGlobalSettings({
      settingsUpdate: setSettingsValue(settingKey, uploadedFileKey),
      actor,
      previousRecord,
    });

    return settings;
  }
}
