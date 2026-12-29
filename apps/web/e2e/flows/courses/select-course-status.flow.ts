import { COURSE_SETTINGS_HANDLES } from "../../data/courses/handles";

import type { Page } from "@playwright/test";
import type { CourseStatus } from "@repo/shared";

/** Picks a status in the course settings card on the course page; the change saves immediately. */
export const selectCourseStatusFlow = async (page: Page, status: CourseStatus) => {
  await page.getByTestId(COURSE_SETTINGS_HANDLES.SETTINGS_CARD_STATUS_SELECT).click();
  await page.getByTestId(COURSE_SETTINGS_HANDLES.statusOption(status)).click();
};
