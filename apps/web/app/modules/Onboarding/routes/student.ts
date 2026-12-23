import { SETTINGS_PAGE_HANDLES } from "../../../../e2e/data/settings/handles";

import type i18next from "i18next";

export const studentSettingsSteps = (t: typeof i18next.t) => [
  {
    selector: "#settings-tabs",
    content: t("studentOnboarding.settings.welcome"),
  },
  {
    selector: "#change-language",
    content: t("studentOnboarding.settings.language"),
  },
  {
    selector: `[data-testid="${SETTINGS_PAGE_HANDLES.SECURITY_TAB}"]`,
    content: t("studentOnboarding.settings.password"),
  },
];

export const studentCoursesSteps = (t: typeof i18next.t) => [
  {
    selector: "#your-list",
    content: t("studentOnboarding.courses.yourList"),
  },
  {
    selector: "#course-filters",
    content: t("studentOnboarding.courses.availableListFilters"),
  },
];

export const studentAnnouncementsSteps = (t: typeof i18next.t) => [
  {
    selector: "#announcements",
    content: t("studentOnboarding.announcements.stayInformed"),
  },
];

export const studentProfileSteps = (t: typeof i18next.t) => [
  {
    selector: "#profile-card",
    content: t("studentOnboarding.profile.info"),
  },
  {
    selector: "#certificates",
    content: t("studentOnboarding.profile.certificates"),
  },
];

export const studentProviderInformationSteps = (t: typeof i18next.t) => [
  {
    selector: "#provider-information",
    content: t("studentOnboarding.providerInformation.welcome"),
  },
];
