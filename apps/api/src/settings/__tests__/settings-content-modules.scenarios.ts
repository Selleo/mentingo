import {
  ALLOWED_ARTICLES_SETTINGS,
  ALLOWED_NEWS_SETTINGS,
  ALLOWED_QA_SETTINGS,
} from "@repo/shared";

export const CONTENT_MODULE_SETTINGS = [
  {
    module: "qa",
    enabledSetting: ALLOWED_QA_SETTINGS.QA_ENABLED,
    accessibilitySetting: ALLOWED_QA_SETTINGS.UNREGISTERED_USER_QA_ACCESSIBILITY,
    moduleDisabledError: "qaPreferences.toast.QANotEnabled",
  },
  {
    module: "news",
    enabledSetting: ALLOWED_NEWS_SETTINGS.NEWS_ENABLED,
    accessibilitySetting: ALLOWED_NEWS_SETTINGS.UNREGISTERED_USER_NEWS_ACCESSIBILITY,
    moduleDisabledError: "newsPreferences.toast.newsNotEnabled",
  },
  {
    module: "articles",
    enabledSetting: ALLOWED_ARTICLES_SETTINGS.ARTICLES_ENABLED,
    accessibilitySetting: ALLOWED_ARTICLES_SETTINGS.UNREGISTERED_USER_ARTICLES_ACCESSIBILITY,
    moduleDisabledError: "articlesPreferences.toast.articlesNotEnabled",
  },
] as const;

export const UNKNOWN_CONTENT_MODULE_SETTING = "unknownSetting";
