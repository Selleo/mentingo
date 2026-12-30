import { getTranslatedApiErrorMessage } from "./getTranslatedApiErrorMessage";

import type { AxiosError } from "axios";
import type { TFunction } from "i18next";
import type { ApiErrorResponse } from "~/api/types";

/**
 * The curriculum forms have no side-by-side conflict review. A failed save leaves the form open so
 * the author can copy the original edits.
 */
export const getLessonSaveErrorMessage = (error: AxiosError, t: TFunction) => {
  const data = error.response?.data as ApiErrorResponse | undefined;
  if (data?.message === "studentLessonView.inline.conflict")
    return t("adminCourseView.curriculum.lesson.toast.contentLessonConflict");

  return getTranslatedApiErrorMessage(error, t, t("common.toast.somethingWentWrong"));
};
