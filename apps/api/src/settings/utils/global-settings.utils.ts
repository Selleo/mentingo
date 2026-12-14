import { DEFAULT_GLOBAL_SETTINGS } from "../constants/settings.constants";

import type { GlobalSettingsJSONContentSchema } from "../schemas/settings.schema";
import type { GlobalSettingsRecord, SettingsImageS3Keys } from "../types/global-settings.types";
import type { SettingsActivityLogSnapshot } from "src/activity-logs/types";

/** Fills settings added after a tenant was created with their defaults and drops internal keys. */
export function parseGlobalSettings(
  globalSettings: GlobalSettingsJSONContentSchema,
): GlobalSettingsJSONContentSchema {
  const publicSettings = { ...globalSettings };
  Reflect.deleteProperty(publicSettings, "userEmailTriggers");

  return {
    ...publicSettings,
    publicCoursePreviewEnabled:
      globalSettings.publicCoursePreviewEnabled ??
      DEFAULT_GLOBAL_SETTINGS.publicCoursePreviewEnabled,
    courseVersioningEnabled:
      globalSettings.courseVersioningEnabled ?? DEFAULT_GLOBAL_SETTINGS.courseVersioningEnabled,
    modernCourseListEnabled:
      globalSettings.modernCourseListEnabled ?? DEFAULT_GLOBAL_SETTINGS.modernCourseListEnabled,
    courseDiscussionsEnabled:
      globalSettings.courseDiscussionsEnabled ?? DEFAULT_GLOBAL_SETTINGS.courseDiscussionsEnabled,
    forumEnabled: globalSettings.forumEnabled ?? DEFAULT_GLOBAL_SETTINGS.forumEnabled,
    gamificationEnabled:
      globalSettings.gamificationEnabled ?? DEFAULT_GLOBAL_SETTINGS.gamificationEnabled,
    leaderboardsEnabled:
      globalSettings.leaderboardsEnabled ?? DEFAULT_GLOBAL_SETTINGS.leaderboardsEnabled,
    leaderboardVisibility:
      globalSettings.leaderboardVisibility ?? DEFAULT_GLOBAL_SETTINGS.leaderboardVisibility,
    learningPathsEnabled:
      globalSettings.learningPathsEnabled ?? DEFAULT_GLOBAL_SETTINGS.learningPathsEnabled,
    calendarEnabled: true,
    liveTrainingEnabled:
      globalSettings.liveTrainingEnabled ?? DEFAULT_GLOBAL_SETTINGS.liveTrainingEnabled,
    liveTrainingMaxParallelSessions:
      globalSettings.liveTrainingMaxParallelSessions ??
      DEFAULT_GLOBAL_SETTINGS.liveTrainingMaxParallelSessions,
    MFAEnforcedRoles: Array.isArray(globalSettings.MFAEnforcedRoles)
      ? globalSettings.MFAEnforcedRoles
      : JSON.parse(globalSettings.MFAEnforcedRoles ?? "[]"),
    loginPageFiles: Array.isArray(globalSettings.loginPageFiles)
      ? globalSettings.loginPageFiles
      : JSON.parse(globalSettings.loginPageFiles ?? "[]"),
    ageLimit: globalSettings.ageLimit ?? null,
    backgroundColor: globalSettings.backgroundColor ?? DEFAULT_GLOBAL_SETTINGS.backgroundColor,
    accentColor: globalSettings.accentColor ?? DEFAULT_GLOBAL_SETTINGS.accentColor,
    featuredCourseId: globalSettings.featuredCourseId ?? DEFAULT_GLOBAL_SETTINGS.featuredCourseId,
  };
}

export function buildGlobalSettingsSnapshot(
  globalSettingsRecord: GlobalSettingsRecord,
): SettingsActivityLogSnapshot {
  return {
    id: globalSettingsRecord.id,
    ...parseGlobalSettings(globalSettingsRecord.settings),
  };
}

export function pickSettingsImageS3Keys(
  globalSettings: GlobalSettingsJSONContentSchema,
): SettingsImageS3Keys {
  const parsedSettings = parseGlobalSettings(globalSettings);

  return {
    platformLogoS3Key: parsedSettings.platformLogoS3Key ?? null,
    platformSimpleLogoS3Key: parsedSettings.platformSimpleLogoS3Key ?? null,
    certificateBackgroundImage: parsedSettings.certificateBackgroundImage ?? null,
    primaryColor: parsedSettings.primaryColor ?? null,
    contrastColor: parsedSettings.contrastColor ?? null,
  };
}
