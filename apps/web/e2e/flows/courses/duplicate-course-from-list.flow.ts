import { COURSES_PAGE_HANDLES, EDIT_COURSE_PAGE_HANDLES } from "../../data/courses/handles";

import type { Page } from "@playwright/test";

const DUPLICATED_COURSE_EDITOR_PATH = /^\/admin\/beta-courses\/([^/]+)$/;

/** Duplicates a listed course from its row actions and returns the ID of the opened copy. */
export const duplicateCourseFromListFlow = async (page: Page, sourceCourseId: string) => {
  await page.getByTestId(COURSES_PAGE_HANDLES.rowActionsTrigger(sourceCourseId)).click();
  await page.getByTestId(COURSES_PAGE_HANDLES.DUPLICATE_ACTION).click();
  await page.waitForURL(
    (url) =>
      DUPLICATED_COURSE_EDITOR_PATH.test(url.pathname) && !url.pathname.endsWith(sourceCourseId),
  );
  await page.getByTestId(EDIT_COURSE_PAGE_HANDLES.PAGE).waitFor();

  const [, copiedCourseId = ""] =
    new URL(page.url()).pathname.match(DUPLICATED_COURSE_EDITOR_PATH) ?? [];

  return copiedCourseId;
};
