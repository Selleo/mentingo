import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { DASHBOARD_SCHEMA_VERSION } from "@repo/shared";

import { EnvService } from "src/env/services/env.service";
import { PermissionsService } from "src/permissions/permissions.service";

import { USER_SETTINGS_NOT_FOUND_MESSAGE } from "../constants/settings.constants";
import { GlobalSettingsService } from "../global/global-settings.service";
import { UserSettingsRepository } from "../user/user-settings.repository";

import {
  assertDashboardWidgetsFitCatalog,
  buildDashboardCatalog,
  buildDefaultDashboardLayout,
  mergeInaccessibleDashboardWidgets,
  normalizeDashboardLayout,
  readDashboardLayout,
} from "./dashboard-layout.utils";

import type { DashboardCatalog } from "./dashboard.types";
import type { DashboardSettingsResponseSchema } from "../schemas/settings.schema";
import type {
  ResetDashboardSettingsBody,
  UpdateDashboardSettingsBody,
} from "../schemas/update-settings.schema";
import type { DashboardLayoutWidget, DashboardSettings } from "@repo/shared";
import type { UUIDType } from "src/common";

const STALE_DASHBOARD_LAYOUT_MESSAGE = "dashboardHome.error.staleLayout";

@Injectable()
export class DashboardSettingsService {
  constructor(
    private readonly userSettingsRepository: UserSettingsRepository,
    private readonly globalSettingsService: GlobalSettingsService,
    private readonly permissionsService: PermissionsService,
    private readonly envService: EnvService,
  ) {}

  async getDashboardSettings(userId: UUIDType): Promise<DashboardSettingsResponseSchema> {
    const storedSettings = await this.userSettingsRepository.findUserSettings(userId);

    if (!storedSettings) throw new NotFoundException(USER_SETTINGS_NOT_FOUND_MESSAGE);

    const catalog = await this.getDashboardCatalog(userId);
    const layout = normalizeDashboardLayout(
      readDashboardLayout(storedSettings.dashboard),
      catalog,
      await this.getDefaultDashboardLayout(userId),
    );

    return { layout, catalog };
  }

  async updateDashboardSettings(
    userId: UUIDType,
    { expectedRevision, widgets }: UpdateDashboardSettingsBody,
  ): Promise<DashboardSettingsResponseSchema> {
    const catalog = await this.getDashboardCatalog(userId);
    assertDashboardWidgetsFitCatalog(widgets, catalog);

    await this.saveNextDashboardRevision(userId, expectedRevision, widgets, catalog);

    return this.getDashboardSettings(userId);
  }

  async resetDashboardSettings(
    userId: UUIDType,
    { expectedRevision }: ResetDashboardSettingsBody,
  ): Promise<DashboardSettingsResponseSchema> {
    const defaults = await this.getDefaultDashboardLayout(userId);
    const catalog = await this.getDashboardCatalog(userId);

    await this.saveNextDashboardRevision(userId, expectedRevision, defaults.widgets, catalog);

    return this.getDashboardSettings(userId);
  }

  /**
   * Stores `widgets` as the next layout revision. Rejects the save when the layout changed since
   * the client read `expectedRevision`, so concurrent editors never overwrite each other.
   */
  private async saveNextDashboardRevision(
    userId: UUIDType,
    expectedRevision: number,
    widgets: readonly DashboardLayoutWidget[],
    catalog: DashboardCatalog,
  ) {
    const defaults = await this.getDefaultDashboardLayout(userId);

    await this.userSettingsRepository.runInTransaction(async (transaction) => {
      const storedSettings = await this.userSettingsRepository.findUserSettingsForUpdate(
        userId,
        transaction,
      );

      if (!storedSettings) throw new NotFoundException(USER_SETTINGS_NOT_FOUND_MESSAGE);

      const currentLayout = readDashboardLayout(storedSettings.dashboard);
      const currentRevision = currentLayout?.revision ?? 0;

      if (currentRevision !== expectedRevision) {
        throw new ConflictException(STALE_DASHBOARD_LAYOUT_MESSAGE);
      }

      const nextLayout: DashboardSettings = {
        schemaVersion: DASHBOARD_SCHEMA_VERSION,
        revision: currentRevision + 1,
        widgets: mergeInaccessibleDashboardWidgets(currentLayout, widgets, catalog, defaults),
      };

      await this.userSettingsRepository.replaceUserSettings(
        userId,
        { ...storedSettings, dashboard: nextLayout },
        transaction,
      );
    });
  }

  private async getDashboardCatalog(userId: UUIDType): Promise<DashboardCatalog> {
    const { permissions } = await this.permissionsService.getUserAccess(userId);

    return buildDashboardCatalog({
      permissions,
      globalSettings: await this.globalSettingsService.getPublicGlobalSettings(),
      isAiConfigured: (await this.envService.getAIConfigured()).enabled,
    });
  }

  private async getDefaultDashboardLayout(userId: UUIDType): Promise<DashboardSettings> {
    const { roleSlugs } = await this.permissionsService.getUserAccess(userId);

    return buildDefaultDashboardLayout(roleSlugs);
  }
}
