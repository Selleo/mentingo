import { COURSE_SETTINGS_HANDLES } from "../../data/courses/handles";
import { openCourseOverviewFlow } from "../learning/open-course-overview.flow";

import type { Page } from "@playwright/test";

/** Opens the course page and expands "More settings" in its course settings card. */
export const openCourseSettingsCardMoreSettingsFlow = async (
  page: Page,
  courseIdOrSlug: string,
) => {
  await openCourseOverviewFlow(page, courseIdOrSlug);
  const settingsCard = page.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD);
  await settingsCard.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD_MORE_TOGGLE).click();

  return settingsCard;
};
