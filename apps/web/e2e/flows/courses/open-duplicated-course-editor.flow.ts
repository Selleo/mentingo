import { EDIT_COURSE_PAGE_HANDLES } from "../../data/courses/handles";

import type { Page } from "@playwright/test";

/** Opens a course editor the way duplication does, with the duplication job attached. */
export const openDuplicatedCourseEditorFlow = async (
  page: Page,
  courseId: string,
  duplicationJobId: string,
) => {
  await page.goto(
    `/admin/beta-courses/${courseId}?duplicationJobId=${encodeURIComponent(duplicationJobId)}`,
  );
  await page.getByTestId(EDIT_COURSE_PAGE_HANDLES.PAGE).waitFor();
};
