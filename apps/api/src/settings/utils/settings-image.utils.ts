import { match } from "ts-pattern";

import { isImageQuality } from "src/file/image-variants/image-variant.utils";

import { SETTINGS_IMAGE_ASSET } from "../constants/settings-image.constants";

import type { GlobalSettingsJSONContentSchema } from "../schemas/settings.schema";
import type { SettingsImageAssetType } from "../types/global-settings.types";
import type { Request } from "express";
import type { ImageQuality } from "src/file/image-variants/image-variant.types";

export function buildSettingsImageUrl(
  assetType: SettingsImageAssetType,
  fileKey: string | null | undefined,
): string | null {
  if (!fileKey) return null;

  return `/api/settings/${assetType}/image?v=${encodeURIComponent(fileKey)}`;
}

export function getSettingsImageKey(
  assetType: SettingsImageAssetType,
  globalSettings: GlobalSettingsJSONContentSchema,
): string | null {
  return match(assetType)
    .with(SETTINGS_IMAGE_ASSET.PLATFORM_LOGO, () => globalSettings.platformLogoS3Key)
    .with(SETTINGS_IMAGE_ASSET.PLATFORM_SIMPLE_LOGO, () => globalSettings.platformSimpleLogoS3Key)
    .with(SETTINGS_IMAGE_ASSET.LOGIN_BACKGROUND, () => globalSettings.loginBackgroundImageS3Key)
    .with(
      SETTINGS_IMAGE_ASSET.CERTIFICATE_BACKGROUND,
      () => globalSettings.certificateBackgroundImage,
    )
    .exhaustive();
}

export function getRequestedImageQuality(request: Request): ImageQuality | undefined {
  const quality = request.query.quality;

  if (typeof quality !== "string" || !isImageQuality(quality)) return undefined;

  return quality;
}

const normalizeEtag = (etag: string) => etag.replace(/^W\//, "").trim();

/** Whether the browser's cached copy, identified by ETag or modification date, is still current. */
export function isCachedCopyCurrent(
  request: Request,
  etag: string | undefined,
  lastModified: Date | undefined,
): boolean {
  const ifNoneMatchHeader = request.headers["if-none-match"];

  if (etag && typeof ifNoneMatchHeader === "string") {
    const requestedEtags = ifNoneMatchHeader.split(",").map(normalizeEtag);

    if (requestedEtags.includes(normalizeEtag(etag)) || ifNoneMatchHeader.includes("*")) {
      return true;
    }
  }

  const ifModifiedSinceHeader = request.headers["if-modified-since"];

  if (lastModified && typeof ifModifiedSinceHeader === "string") {
    const ifModifiedSince = new Date(ifModifiedSinceHeader);

    if (!Number.isNaN(ifModifiedSince.getTime()) && lastModified <= ifModifiedSince) return true;
  }

  return false;
}
