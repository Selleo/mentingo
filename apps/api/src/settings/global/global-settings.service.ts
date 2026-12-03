import { Injectable, NotFoundException } from "@nestjs/common";

import { FileService } from "src/file/file.service";
import { IMAGE_QUALITY } from "src/file/image-variants/image-variant.constants";

import { SETTINGS_IMAGE_ASSET } from "../constants/settings-image.constants";
import { GLOBAL_SETTINGS_NOT_FOUND_MESSAGE } from "../constants/settings.constants";
import { parseGlobalSettings, pickSettingsImageS3Keys } from "../utils/global-settings.utils";
import { buildSettingsImageUrl } from "../utils/settings-image.utils";

import { GlobalSettingsRepository } from "./global-settings.repository";

import type { GlobalSettingsJSONContentSchema } from "../schemas/settings.schema";
import type { GlobalSettingsRecord, SettingsImageS3Keys } from "../types/global-settings.types";
import type { DatabasePg, UUIDType } from "src/common";

@Injectable()
export class GlobalSettingsService {
  constructor(
    private readonly globalSettingsRepository: GlobalSettingsRepository,
    private readonly fileService: FileService,
  ) {}

  /** Reads the global settings and locks them until `transaction` ends. */
  async getGlobalSettingsRecordForUpdate(transaction: DatabasePg): Promise<GlobalSettingsRecord> {
    const globalSettingsRecord =
      await this.globalSettingsRepository.findGlobalSettingsForUpdate(transaction);

    if (!globalSettingsRecord) throw new NotFoundException(GLOBAL_SETTINGS_NOT_FOUND_MESSAGE);

    return globalSettingsRecord;
  }

  async getGlobalSettingsRecord(): Promise<GlobalSettingsRecord> {
    const globalSettingsRecord = await this.globalSettingsRepository.findGlobalSettings();

    if (!globalSettingsRecord) throw new NotFoundException(GLOBAL_SETTINGS_NOT_FOUND_MESSAGE);

    return globalSettingsRecord;
  }

  /** Global settings with signed storage URLs for branding images, for server-side consumers. */
  async getGlobalSettings(): Promise<GlobalSettingsJSONContentSchema> {
    const { settings } = await this.getGlobalSettingsRecord();

    return this.withSignedImageUrls(await this.withTrainerCount(parseGlobalSettings(settings)));
  }

  /** Global settings with cacheable API image URLs, safe to serve to anonymous visitors. */
  async getPublicGlobalSettings(): Promise<GlobalSettingsJSONContentSchema> {
    const { settings } = await this.getGlobalSettingsRecord();
    const parsedSettings = await this.withTrainerCount(parseGlobalSettings(settings));

    return {
      ...parsedSettings,
      platformLogoS3Key: buildSettingsImageUrl(
        SETTINGS_IMAGE_ASSET.PLATFORM_LOGO,
        parsedSettings.platformLogoS3Key,
      ),
      platformSimpleLogoS3Key: buildSettingsImageUrl(
        SETTINGS_IMAGE_ASSET.PLATFORM_SIMPLE_LOGO,
        parsedSettings.platformSimpleLogoS3Key,
      ),
      loginBackgroundImageS3Key: buildSettingsImageUrl(
        SETTINGS_IMAGE_ASSET.LOGIN_BACKGROUND,
        parsedSettings.loginBackgroundImageS3Key,
      ),
      certificateBackgroundImage: buildSettingsImageUrl(
        SETTINGS_IMAGE_ASSET.CERTIFICATE_BACKGROUND,
        parsedSettings.certificateBackgroundImage,
      ),
    };
  }

  async getGlobalSettingsByTenantId(tenantId: UUIDType): Promise<GlobalSettingsJSONContentSchema> {
    const { settings } = await this.getGlobalSettingsRecordByTenantId(tenantId);
    const parsedSettings = parseGlobalSettings(settings);

    return this.withSignedImageUrls({
      ...parsedSettings,
      trainerRoleUserCount:
        await this.globalSettingsRepository.countActiveTrainersByTenantId(tenantId),
    });
  }

  async getImageS3Keys(): Promise<SettingsImageS3Keys> {
    const { settings } = await this.getGlobalSettingsRecord();

    return pickSettingsImageS3Keys(settings);
  }

  async getImageS3KeysByTenantId(tenantId: UUIDType): Promise<SettingsImageS3Keys> {
    const { settings } = await this.getGlobalSettingsRecordByTenantId(tenantId);

    return pickSettingsImageS3Keys(settings);
  }

  async isLiveTrainingEnabledForTenant(tenantId: UUIDType): Promise<boolean> {
    const { settings } = await this.getGlobalSettingsRecordByTenantId(tenantId);

    return parseGlobalSettings(settings).liveTrainingEnabled;
  }

  async getLiveTrainingMaxParallelSessions(): Promise<number> {
    const { settings } = await this.getGlobalSettingsRecord();

    return parseGlobalSettings(settings).liveTrainingMaxParallelSessions;
  }

  async withTrainerCount(
    globalSettings: GlobalSettingsJSONContentSchema,
  ): Promise<GlobalSettingsJSONContentSchema> {
    return {
      ...globalSettings,
      trainerRoleUserCount: await this.globalSettingsRepository.countActiveTrainers(),
    };
  }

  private async getGlobalSettingsRecordByTenantId(
    tenantId: UUIDType,
  ): Promise<GlobalSettingsRecord> {
    const globalSettingsRecord =
      await this.globalSettingsRepository.findGlobalSettingsByTenantId(tenantId);

    if (!globalSettingsRecord) throw new NotFoundException(GLOBAL_SETTINGS_NOT_FOUND_MESSAGE);

    return globalSettingsRecord;
  }

  private async withSignedImageUrls(
    globalSettings: GlobalSettingsJSONContentSchema,
  ): Promise<GlobalSettingsJSONContentSchema> {
    const signFileUrl = async (
      fileKey: string | null | undefined,
      quality: (typeof IMAGE_QUALITY)[keyof typeof IMAGE_QUALITY],
    ) => (fileKey ? this.fileService.getFileUrl(fileKey, { quality }) : null);

    return {
      ...globalSettings,
      platformLogoS3Key: await signFileUrl(globalSettings.platformLogoS3Key, IMAGE_QUALITY.SM),
      platformSimpleLogoS3Key: await signFileUrl(
        globalSettings.platformSimpleLogoS3Key,
        IMAGE_QUALITY.XXS,
      ),
      loginBackgroundImageS3Key: await signFileUrl(
        globalSettings.loginBackgroundImageS3Key,
        IMAGE_QUALITY.XL,
      ),
      certificateBackgroundImage: await signFileUrl(
        globalSettings.certificateBackgroundImage,
        IMAGE_QUALITY.LG,
      ),
    };
  }
}
