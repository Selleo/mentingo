import { Module } from "@nestjs/common";

import { BunnyStreamModule } from "src/bunny/bunnyStream.module";
import { BunnyStreamService } from "src/bunny/bunnyStream.service";
import { EmailModule } from "src/common/emails/emails.module";
import { DisallowInSupportModeGuard } from "src/common/guards/disallow-support-mode.guard";
import { FileModule } from "src/file/files.module";
import { LocalizationModule } from "src/localization/localization.module";
import { PermissionsModule } from "src/permissions/permissions.module";
import { S3Module } from "src/s3/s3.module";
import { S3Service } from "src/s3/s3.service";
import { StatisticsModule } from "src/statistics/statistics.module";

import { BrandingSettingsService } from "./branding/branding-settings.service";
import { CompanyInformationService } from "./company-information/company-information.service";
import { DashboardSettingsService } from "./dashboard/dashboard-settings.service";
import { FeatureSettingsRepository } from "./features/feature-settings.repository";
import { FeatureSettingsService } from "./features/feature-settings.service";
import { GlobalSettingsUpdateService } from "./global/global-settings-update.service";
import { GlobalSettingsRepository } from "./global/global-settings.repository";
import { GlobalSettingsService } from "./global/global-settings.service";
import { LoginPageFilesRepository } from "./login-page-files/login-page-files.repository";
import { LoginPageFilesService } from "./login-page-files/login-page-files.service";
import { RegistrationFormRepository } from "./registration-form/registration-form.repository";
import { RegistrationFormService } from "./registration-form/registration-form.service";
import { SettingsController } from "./settings.controller";
import { SettingsService } from "./settings.service";
import { UserSettingsRepository } from "./user/user-settings.repository";
import { UserSettingsService } from "./user/user-settings.service";

@Module({
  imports: [
    EmailModule,
    FileModule,
    PermissionsModule,
    S3Module,
    BunnyStreamModule,
    StatisticsModule,
    LocalizationModule,
  ],
  controllers: [SettingsController],
  providers: [
    SettingsService,
    GlobalSettingsRepository,
    GlobalSettingsService,
    GlobalSettingsUpdateService,
    FeatureSettingsRepository,
    FeatureSettingsService,
    BrandingSettingsService,
    CompanyInformationService,
    UserSettingsRepository,
    UserSettingsService,
    DashboardSettingsService,
    RegistrationFormRepository,
    RegistrationFormService,
    LoginPageFilesRepository,
    LoginPageFilesService,
    S3Service,
    BunnyStreamService,
    DisallowInSupportModeGuard,
  ],
  exports: [SettingsService],
})
export class SettingsModule {}
