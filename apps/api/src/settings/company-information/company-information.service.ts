import { Injectable, NotFoundException } from "@nestjs/common";

import {
  COMPANY_INFORMATION_NOT_FOUND_MESSAGE,
  DEFAULT_GLOBAL_SETTINGS,
} from "../constants/settings.constants";
import { GlobalSettingsUpdateService } from "../global/global-settings-update.service";
import { GlobalSettingsRepository } from "../global/global-settings.repository";
import { setSettingsValue } from "../utils/settings-sql.utils";

import type { CompanyInformaitonJSONSchema } from "../schemas/company-information.schema";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class CompanyInformationService {
  constructor(
    private readonly globalSettingsRepository: GlobalSettingsRepository,
    private readonly globalSettingsUpdateService: GlobalSettingsUpdateService,
  ) {}

  /** Returns the company information, storing empty defaults first for tenants that have none. */
  async getCompanyInformation(): Promise<CompanyInformaitonJSONSchema> {
    const globalSettingsRecord = await this.globalSettingsRepository.findGlobalSettings();
    const companyInformation = globalSettingsRecord?.settings.companyInformation;

    if (companyInformation) return companyInformation;

    return this.updateCompanyInformation({ ...DEFAULT_GLOBAL_SETTINGS.companyInformation });
  }

  async getCompanyInformationByTenantId(tenantId: UUIDType): Promise<CompanyInformaitonJSONSchema> {
    const globalSettingsRecord =
      await this.globalSettingsRepository.findGlobalSettingsByTenantId(tenantId);

    return (
      globalSettingsRecord?.settings.companyInformation ??
      DEFAULT_GLOBAL_SETTINGS.companyInformation
    );
  }

  /** Merges `companyInformation` into the stored fields; fields left out keep their value. */
  async updateCompanyInformation(
    companyInformation: CompanyInformaitonJSONSchema,
    actor?: CurrentUserType,
  ): Promise<CompanyInformaitonJSONSchema> {
    const previousRecord = await this.globalSettingsRepository.findGlobalSettings();

    if (!previousRecord) throw new NotFoundException(COMPANY_INFORMATION_NOT_FOUND_MESSAGE);

    const mergedCompanyInformation = {
      ...previousRecord.settings.companyInformation,
      ...companyInformation,
    };

    const { settings } = await this.globalSettingsUpdateService.updateGlobalSettings({
      settingsUpdate: setSettingsValue("companyInformation", mergedCompanyInformation),
      actor,
      previousRecord,
    });

    return settings.companyInformation ?? mergedCompanyInformation;
  }
}
