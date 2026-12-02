import { BadRequestException, Injectable } from "@nestjs/common";
import {
  ALLOWED_ARTICLES_SETTINGS,
  ALLOWED_NEWS_SETTINGS,
  ALLOWED_QA_SETTINGS,
  COURSE_STATUSES,
} from "@repo/shared";

import { UnregisteredUserCoursesAccessDisabledEvent } from "src/events";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { GlobalSettingsUpdateService } from "../global/global-settings-update.service";
import { GlobalSettingsRepository } from "../global/global-settings.repository";
import { GlobalSettingsService } from "../global/global-settings.service";
import { parseGlobalSettings } from "../utils/global-settings.utils";
import {
  mergeSettingsValues,
  setSettingsValue,
  settingsWithoutKey,
} from "../utils/settings-sql.utils";

import { FeatureSettingsRepository } from "./feature-settings.repository";

import type { GlobalSettingsJSONContentSchema } from "../schemas/settings.schema";
import type {
  AllowedAgeLimit,
  AllowedCurrency,
  UpdateGlobalColorSchemaBody,
  UpdateLeaderboardSettingsBody,
  UpdateMFAEnforcedRolesRequest,
} from "../schemas/update-settings.schema";
import type { BooleanGlobalSettingKey, GlobalSettingsRecord } from "../types/global-settings.types";
import type { AllowedArticlesSettings, AllowedNewsSettings, AllowedQASettings } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class FeatureSettingsService {
  constructor(
    private readonly featureSettingsRepository: FeatureSettingsRepository,
    private readonly globalSettingsRepository: GlobalSettingsRepository,
    private readonly globalSettingsService: GlobalSettingsService,
    private readonly globalSettingsUpdateService: GlobalSettingsUpdateService,
    private readonly outboxPublisher: OutboxPublisher,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
  ) {}

  async updateGlobalUnregisteredUserCoursesAccessibility(actor?: CurrentUserType) {
    const updatedRecord = await this.tenantDbRunnerService.transaction(async () => {
      const previousRecord = await this.globalSettingsService.getGlobalSettingsRecord();
      const toggledRecord = await this.toggleGlobalSetting(
        "unregisteredUserCoursesAccessibility",
        actor,
        previousRecord,
      );

      if (previousRecord.settings.unregisteredUserCoursesAccessibility) {
        await this.outboxPublisher.publish(
          new UnregisteredUserCoursesAccessDisabledEvent({ settingsId: toggledRecord.id }),
        );
      }

      return toggledRecord;
    });

    return parseGlobalSettings(updatedRecord.settings);
  }

  async updateGlobalModernCourseListEnabled(actor?: CurrentUserType) {
    return parseGlobalSettings(
      (await this.toggleGlobalSetting("modernCourseListEnabled", actor)).settings,
    );
  }

  async updateGlobalPublicCoursePreviewEnabled(actor?: CurrentUserType) {
    return parseGlobalSettings(
      (await this.toggleGlobalSetting("publicCoursePreviewEnabled", actor)).settings,
    );
  }

  async updateGlobalCourseDiscussionsEnabled(actor?: CurrentUserType) {
    return parseGlobalSettings(
      (await this.toggleGlobalSetting("courseDiscussionsEnabled", actor)).settings,
    );
  }

  async updateGlobalForumEnabled(actor?: CurrentUserType) {
    return parseGlobalSettings((await this.toggleGlobalSetting("forumEnabled", actor)).settings);
  }

  async updateGlobalLearningPathsEnabled(actor?: CurrentUserType) {
    return parseGlobalSettings(
      (await this.toggleGlobalSetting("learningPathsEnabled", actor)).settings,
    );
  }

  async updateGlobalGamificationEnabled(actor?: CurrentUserType) {
    return parseGlobalSettings(
      (await this.toggleGlobalSetting("gamificationEnabled", actor)).settings,
    );
  }

  async updateGlobalInviteOnlyRegistration(actor?: CurrentUserType) {
    return (await this.toggleGlobalSetting("inviteOnlyRegistration", actor)).settings;
  }

  async updateGlobalCalendarEnabled(actor?: CurrentUserType) {
    const { settings } = await this.globalSettingsUpdateService.updateGlobalSettings({
      settingsUpdate: setSettingsValue("calendarEnabled", true),
      actor,
    });

    return this.globalSettingsService.withTrainerCount(parseGlobalSettings(settings));
  }

  /** Live training needs the calendar, so enabling it keeps the calendar on as well. */
  async updateGlobalLiveTrainingEnabled(actor?: CurrentUserType) {
    const previousRecord = await this.globalSettingsService.getGlobalSettingsRecord();
    const nextLiveTrainingEnabled = !parseGlobalSettings(previousRecord.settings)
      .liveTrainingEnabled;

    if (
      !nextLiveTrainingEnabled &&
      (await this.globalSettingsRepository.countActiveTrainers()) > 0
    ) {
      throw new BadRequestException(
        "adminPreferences.errors.liveTrainingDisableBlockedByTrainerRole",
      );
    }

    const { settings } = await this.globalSettingsUpdateService.updateGlobalSettings({
      settingsUpdate: mergeSettingsValues({
        liveTrainingEnabled: nextLiveTrainingEnabled,
        calendarEnabled: true,
      }),
      actor,
      previousRecord,
    });

    return this.globalSettingsService.withTrainerCount(parseGlobalSettings(settings));
  }

  async updateLiveTrainingMaxParallelSessions(
    maxParallelSessions: number,
    actor?: CurrentUserType,
  ) {
    const { settings } = await this.globalSettingsUpdateService.updateGlobalSettings({
      settingsUpdate: setSettingsValue(
        "liveTrainingMaxParallelSessions",
        Math.floor(maxParallelSessions),
      ),
      actor,
    });

    return this.globalSettingsService.withTrainerCount(parseGlobalSettings(settings));
  }

  async updateGlobalColorSchema(
    { primaryColor, contrastColor, backgroundColor, accentColor }: UpdateGlobalColorSchemaBody,
    actor?: CurrentUserType,
  ) {
    const { settings } = await this.globalSettingsUpdateService.updateGlobalSettings({
      settingsUpdate: mergeSettingsValues({
        primaryColor,
        contrastColor,
        backgroundColor,
        accentColor,
      }),
      actor,
    });

    return parseGlobalSettings(settings);
  }

  async updateGlobalLeaderboardSettings(
    body: UpdateLeaderboardSettingsBody,
    actor?: CurrentUserType,
  ) {
    const { settings } = await this.globalSettingsUpdateService.updateGlobalSettings({
      settingsUpdate: mergeSettingsValues(body),
      actor,
    });

    return parseGlobalSettings(settings);
  }

  async updateGlobalFeaturedCourse(featuredCourseId: UUIDType | null, actor?: CurrentUserType) {
    if (featuredCourseId) await this.assertCourseCanBeFeatured(featuredCourseId);

    const { settings } = await this.globalSettingsUpdateService.updateGlobalSettings({
      settingsUpdate: featuredCourseId
        ? setSettingsValue("featuredCourseId", featuredCourseId)
        : settingsWithoutKey("featuredCourseId"),
      actor,
    });

    return parseGlobalSettings(settings);
  }

  async clearFeaturedCoursesIfMatches(courseIds: UUIDType | UUIDType[], dbInstance?: DatabasePg) {
    const courseIdsToClear = Array.isArray(courseIds) ? courseIds : [courseIds];

    if (!courseIdsToClear.length) return;

    await this.globalSettingsRepository.clearFeaturedCourses(courseIdsToClear, dbInstance);
  }

  async updateMFAEnforcedRoles(
    rolesRequest: UpdateMFAEnforcedRolesRequest,
    actor?: CurrentUserType,
  ) {
    const enforcedRoles = Object.entries(rolesRequest)
      .filter(([, shouldEnforce]) => shouldEnforce === true)
      .map(([roleSlug]) => roleSlug);

    return this.updateGlobalSettingValue("MFAEnforcedRoles", enforcedRoles, actor);
  }

  async updateDefaultCourseCurrency(currency: AllowedCurrency, actor?: CurrentUserType) {
    return this.updateGlobalSettingValue("defaultCourseCurrency", currency, actor);
  }

  async updateAgeLimit(ageLimit: AllowedAgeLimit, actor?: CurrentUserType) {
    return this.updateGlobalSettingValue("ageLimit", ageLimit, actor);
  }

  async updateQASetting(setting: AllowedQASettings) {
    return this.toggleContentModuleSetting(
      setting,
      ALLOWED_QA_SETTINGS.QA_ENABLED,
      "qaPreferences.toast.QANotEnabled",
    );
  }

  async updateNewsSetting(setting: AllowedNewsSettings) {
    return this.toggleContentModuleSetting(
      setting,
      ALLOWED_NEWS_SETTINGS.NEWS_ENABLED,
      "newsPreferences.toast.newsNotEnabled",
    );
  }

  async updateArticlesSetting(setting: AllowedArticlesSettings) {
    return this.toggleContentModuleSetting(
      setting,
      ALLOWED_ARTICLES_SETTINGS.ARTICLES_ENABLED,
      "articlesPreferences.toast.articlesNotEnabled",
    );
  }

  private async toggleGlobalSetting(
    settingKey: BooleanGlobalSettingKey,
    actor?: CurrentUserType,
    previousRecord?: GlobalSettingsRecord,
  ): Promise<GlobalSettingsRecord> {
    const recordBeforeToggle =
      previousRecord ?? (await this.globalSettingsService.getGlobalSettingsRecord());
    const currentValue = parseGlobalSettings(recordBeforeToggle.settings)[settingKey];

    return this.globalSettingsUpdateService.updateGlobalSettings({
      settingsUpdate: setSettingsValue(settingKey, !currentValue),
      actor,
      previousRecord: recordBeforeToggle,
    });
  }

  private async updateGlobalSettingValue(
    settingKey: keyof GlobalSettingsJSONContentSchema,
    value: unknown,
    actor?: CurrentUserType,
  ): Promise<GlobalSettingsJSONContentSchema> {
    const { settings } = await this.globalSettingsUpdateService.updateGlobalSettings({
      settingsUpdate: setSettingsValue(settingKey, value),
      actor,
    });

    return settings;
  }

  /** Module sub-settings, such as visitor access, can only change while the module is enabled. */
  private async toggleContentModuleSetting(
    setting: BooleanGlobalSettingKey,
    moduleEnabledSetting: BooleanGlobalSettingKey,
    moduleDisabledError: string,
  ) {
    const previousRecord = await this.globalSettingsService.getGlobalSettingsRecord();

    if (!previousRecord.settings[moduleEnabledSetting] && setting !== moduleEnabledSetting) {
      throw new BadRequestException(moduleDisabledError);
    }

    const { settings } = await this.globalSettingsRepository.updateGlobalSettings(
      setSettingsValue(setting, !previousRecord.settings[setting]),
    );

    return settings;
  }

  private async assertCourseCanBeFeatured(courseId: UUIDType) {
    const course = await this.featureSettingsRepository.findCoursePublication(courseId);

    if (!course || course.status !== COURSE_STATUSES.PUBLISHED || course.isArchived) {
      throw new BadRequestException("common.toast.somethingWentWrong");
    }
  }
}
