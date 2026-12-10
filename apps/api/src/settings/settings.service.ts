import { Injectable } from "@nestjs/common";

import { BrandingSettingsService } from "./branding/branding-settings.service";
import { CompanyInformationService } from "./company-information/company-information.service";
import { DashboardSettingsService } from "./dashboard/dashboard-settings.service";
import { FeatureSettingsService } from "./features/feature-settings.service";
import { GlobalSettingsService } from "./global/global-settings.service";
import { LoginPageFilesService } from "./login-page-files/login-page-files.service";
import { RegistrationFormService } from "./registration-form/registration-form.service";
import { UserSettingsService } from "./user/user-settings.service";

import type { CompanyInformaitonJSONSchema } from "./schemas/company-information.schema";
import type { UpdateRegistrationFormBody } from "./schemas/registration-form.schema";
import type {
  SettingsJSONContentSchema,
  UploadFilesToLoginPageBody,
} from "./schemas/settings.schema";
import type {
  AllowedAgeLimit,
  AllowedCurrency,
  ResetDashboardSettingsBody,
  UpdateDashboardSettingsBody,
  UpdateGlobalColorSchemaBody,
  UpdateLeaderboardSettingsBody,
  UpdateMFAEnforcedRolesRequest,
  UpdateNotificationPreferencesBody,
  UpdateSettingsBody,
} from "./schemas/update-settings.schema";
import type { SettingsImageAssetType } from "./types/global-settings.types";
import type {
  AllowedArticlesSettings,
  AllowedNewsSettings,
  AllowedQASettings,
  SupportedLanguages,
} from "@repo/shared";
import type { Request, Response } from "express";
import type { DatabasePg, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { CreateSettingsForUsersItem } from "src/settings/types/create-settings-for-users.types";

/**
 * Entry point for settings used by the controller and other modules. Each area lives in its own
 * service under `src/settings/<area>/`; this facade only delegates.
 */
@Injectable()
export class SettingsService {
  constructor(
    private readonly globalSettingsService: GlobalSettingsService,
    private readonly featureSettingsService: FeatureSettingsService,
    private readonly brandingSettingsService: BrandingSettingsService,
    private readonly companyInformationService: CompanyInformationService,
    private readonly userSettingsService: UserSettingsService,
    private readonly dashboardSettingsService: DashboardSettingsService,
    private readonly registrationFormService: RegistrationFormService,
    private readonly loginPageFilesService: LoginPageFilesService,
  ) {}

  async getGlobalSettings() {
    return this.globalSettingsService.getGlobalSettings();
  }

  async getPublicGlobalSettings() {
    return this.globalSettingsService.getPublicGlobalSettings();
  }

  async getGlobalSettingsByTenantId(tenantId: UUIDType) {
    return this.globalSettingsService.getGlobalSettingsByTenantId(tenantId);
  }

  async getImageS3Keys() {
    return this.globalSettingsService.getImageS3Keys();
  }

  async getImageS3KeysByTenantId(tenantId: UUIDType) {
    return this.globalSettingsService.getImageS3KeysByTenantId(tenantId);
  }

  async isLiveTrainingEnabledForTenant(tenantId: UUIDType) {
    return this.globalSettingsService.isLiveTrainingEnabledForTenant(tenantId);
  }

  async getLiveTrainingMaxParallelSessions() {
    return this.globalSettingsService.getLiveTrainingMaxParallelSessions();
  }

  async updateGlobalUnregisteredUserCoursesAccessibility(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalUnregisteredUserCoursesAccessibility(actor);
  }

  async updateGlobalModernCourseListEnabled(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalModernCourseListEnabled(actor);
  }

  async updateGlobalPublicCoursePreviewEnabled(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalPublicCoursePreviewEnabled(actor);
  }

  async updateGlobalCourseVersioningEnabled(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalCourseVersioningEnabled(actor);
  }

  async updateGlobalCourseDiscussionsEnabled(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalCourseDiscussionsEnabled(actor);
  }

  async updateGlobalForumEnabled(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalForumEnabled(actor);
  }

  async updateGlobalLearningPathsEnabled(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalLearningPathsEnabled(actor);
  }

  async updateGlobalGamificationEnabled(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalGamificationEnabled(actor);
  }

  async updateGlobalInviteOnlyRegistration(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalInviteOnlyRegistration(actor);
  }

  async updateGlobalCalendarEnabled(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalCalendarEnabled(actor);
  }

  async updateGlobalLiveTrainingEnabled(actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalLiveTrainingEnabled(actor);
  }

  async updateLiveTrainingMaxParallelSessions(
    maxParallelSessions: number,
    actor?: CurrentUserType,
  ) {
    return this.featureSettingsService.updateLiveTrainingMaxParallelSessions(
      maxParallelSessions,
      actor,
    );
  }

  async updateGlobalColorSchema(colorSchema: UpdateGlobalColorSchemaBody, actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalColorSchema(colorSchema, actor);
  }

  async updateGlobalLeaderboardSettings(
    leaderboardSettings: UpdateLeaderboardSettingsBody,
    actor?: CurrentUserType,
  ) {
    return this.featureSettingsService.updateGlobalLeaderboardSettings(leaderboardSettings, actor);
  }

  async updateGlobalFeaturedCourse(featuredCourseId: UUIDType | null, actor?: CurrentUserType) {
    return this.featureSettingsService.updateGlobalFeaturedCourse(featuredCourseId, actor);
  }

  async clearFeaturedCoursesIfMatches(courseIds: UUIDType | UUIDType[], dbInstance?: DatabasePg) {
    return this.featureSettingsService.clearFeaturedCoursesIfMatches(courseIds, dbInstance);
  }

  async updateMFAEnforcedRoles(
    rolesRequest: UpdateMFAEnforcedRolesRequest,
    actor?: CurrentUserType,
  ) {
    return this.featureSettingsService.updateMFAEnforcedRoles(rolesRequest, actor);
  }

  async updateDefaultCourseCurrency(currency: AllowedCurrency, actor?: CurrentUserType) {
    return this.featureSettingsService.updateDefaultCourseCurrency(currency, actor);
  }

  async updateAgeLimit(ageLimit: AllowedAgeLimit, actor?: CurrentUserType) {
    return this.featureSettingsService.updateAgeLimit(ageLimit, actor);
  }

  async updateQASetting(setting: AllowedQASettings, actor?: CurrentUserType) {
    return this.featureSettingsService.updateQASetting(setting, actor);
  }

  async updateNewsSetting(setting: AllowedNewsSettings, actor?: CurrentUserType) {
    return this.featureSettingsService.updateNewsSetting(setting, actor);
  }

  async updateArticlesSetting(setting: AllowedArticlesSettings, actor?: CurrentUserType) {
    return this.featureSettingsService.updateArticlesSetting(setting, actor);
  }

  async uploadPlatformLogo(file: Express.Multer.File | null | undefined, actor?: CurrentUserType) {
    return this.brandingSettingsService.uploadPlatformLogo(file, actor);
  }

  async uploadPlatformSimpleLogo(
    file: Express.Multer.File | null | undefined,
    actor?: CurrentUserType,
  ) {
    return this.brandingSettingsService.uploadPlatformSimpleLogo(file, actor);
  }

  async uploadLoginBackgroundImage(
    file: Express.Multer.File | null | undefined,
    actor?: CurrentUserType,
  ) {
    return this.brandingSettingsService.uploadLoginBackgroundImage(file, actor);
  }

  async updateCertificateBackground(file: Express.Multer.File | null, actor?: CurrentUserType) {
    return this.brandingSettingsService.updateCertificateBackground(file, actor);
  }

  async getPlatformLogoUrl() {
    return this.brandingSettingsService.getPlatformLogoUrl();
  }

  async getPlatformSimpleLogoUrl() {
    return this.brandingSettingsService.getPlatformSimpleLogoUrl();
  }

  async getLoginBackgroundImageUrl() {
    return this.brandingSettingsService.getLoginBackgroundImageUrl();
  }

  async streamSettingsImageByAssetType(
    request: Request,
    response: Response,
    assetType: SettingsImageAssetType,
  ) {
    return this.brandingSettingsService.streamSettingsImageByAssetType(
      request,
      response,
      assetType,
    );
  }

  async getPwaManifest() {
    return this.brandingSettingsService.getPwaManifest();
  }

  async getPlatformLogoBuffer() {
    return this.brandingSettingsService.getPlatformLogoBuffer();
  }

  async getEmailBorderCircleBuffer() {
    return this.brandingSettingsService.getEmailBorderCircleBuffer();
  }

  async getCompanyInformation() {
    return this.companyInformationService.getCompanyInformation();
  }

  async getCompanyInformationByTenantId(tenantId: UUIDType) {
    return this.companyInformationService.getCompanyInformationByTenantId(tenantId);
  }

  async updateCompanyInformation(
    companyInformation: CompanyInformaitonJSONSchema,
    actor?: CurrentUserType,
  ) {
    return this.companyInformationService.updateCompanyInformation(companyInformation, actor);
  }

  async getCurrentUserSettings(currentUser: CurrentUserType) {
    return this.userSettingsService.getCurrentUserSettings(currentUser);
  }

  async getUserSettings(userId: UUIDType, dbInstance?: DatabasePg) {
    return this.userSettingsService.getUserSettings(userId, dbInstance);
  }

  async updateUserSettings(userId: UUIDType, updatedSettings: UpdateSettingsBody) {
    return this.userSettingsService.updateUserSettings(userId, updatedSettings);
  }

  async updateNotificationPreferences(
    userId: UUIDType,
    preferences: UpdateNotificationPreferencesBody,
  ) {
    return this.userSettingsService.updateNotificationPreferences(userId, preferences);
  }

  async updateAdminNewUserNotification(userId: UUIDType) {
    return this.userSettingsService.updateAdminNewUserNotification(userId);
  }

  async updateAdminFinishedCourseNotification(userId: UUIDType) {
    return this.userSettingsService.updateAdminFinishedCourseNotification(userId);
  }

  async updateAdminSetOverdueCourseNotificationForUser(userId: UUIDType) {
    return this.userSettingsService.updateAdminSetOverdueCourseNotificationForUser(userId);
  }

  async updateConfigWarningDismissed(userId: UUIDType, dismissed: boolean) {
    return this.userSettingsService.updateConfigWarningDismissed(userId, dismissed);
  }

  async createSettingsIfNotExists(
    userId: UUIDType | null,
    roleSlugs: string[],
    customSettings?: Partial<SettingsJSONContentSchema>,
    dbInstance?: DatabasePg,
  ) {
    return this.userSettingsService.createSettingsIfNotExists(
      userId,
      roleSlugs,
      customSettings,
      dbInstance,
    );
  }

  async createSettingsForUsers(
    userSettings: CreateSettingsForUsersItem[],
    dbInstance?: DatabasePg,
  ) {
    return this.userSettingsService.createSettingsForUsers(userSettings, dbInstance);
  }

  async getDashboardSettings(userId: UUIDType) {
    return this.dashboardSettingsService.getDashboardSettings(userId);
  }

  async updateDashboardSettings(userId: UUIDType, body: UpdateDashboardSettingsBody) {
    return this.dashboardSettingsService.updateDashboardSettings(userId, body);
  }

  async resetDashboardSettings(userId: UUIDType, body: ResetDashboardSettingsBody) {
    return this.dashboardSettingsService.resetDashboardSettings(userId, body);
  }

  async getRegistrationForm(dbInstance?: DatabasePg) {
    return this.registrationFormService.getRegistrationForm(dbInstance);
  }

  async getAdminRegistrationForm(dbInstance?: DatabasePg) {
    return this.registrationFormService.getAdminRegistrationForm(dbInstance);
  }

  async getLocalizedRegistrationForm(language: SupportedLanguages, dbInstance?: DatabasePg) {
    return this.registrationFormService.getLocalizedRegistrationForm(language, dbInstance);
  }

  async updateRegistrationForm(body: UpdateRegistrationFormBody) {
    return this.registrationFormService.updateRegistrationForm(body);
  }

  async getLoginPageFiles() {
    return this.loginPageFilesService.getLoginPageFiles();
  }

  async uploadLoginPageFile(
    uploadedData: UploadFilesToLoginPageBody,
    file: Express.Multer.File,
    currentUser: CurrentUserType,
  ) {
    return this.loginPageFilesService.uploadLoginPageFile(uploadedData, file, currentUser);
  }

  async streamLoginPageFile(resourceId: UUIDType, request: Request, response: Response) {
    return this.loginPageFilesService.streamLoginPageFile(resourceId, request, response);
  }

  async deleteLoginPageFile(resourceId: UUIDType) {
    return this.loginPageFilesService.deleteLoginPageFile(resourceId);
  }
}
