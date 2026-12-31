export const ALLOWED_CURRENCIES = ["pln", "usd", "eur", "gbp"] as const;

export const SETTINGS_TABS = {
  ACCOUNT: "account",
  NOTIFICATIONS: "notifications",
  SECURITY: "security",
  ORGANIZATION: "organization",
  LOGIN_METHODS: "loginMethods",
  PLATFORM_CUSTOMIZATION: "platformCustomization",
  FEATURES: "features",
  INTEGRATIONS: "integrations",
  BILLING: "billing",
} as const;

export type SettingsTabValue = (typeof SETTINGS_TABS)[keyof typeof SETTINGS_TABS];

export const SETTINGS_TAB_QUERY_PARAM = "tab";
