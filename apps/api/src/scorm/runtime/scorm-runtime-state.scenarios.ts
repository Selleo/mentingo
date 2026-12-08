import { SCORM_SUCCESS_STATUS } from "@repo/shared";

import { SCORM_1_2_LESSON_STATUS } from "../scorm-runtime.constants";

export const PROTECTED_COMPLETION_COMMITS = [
  {
    storedStatus: SCORM_1_2_LESSON_STATUS.COMPLETED,
    storedSuccessStatus: SCORM_SUCCESS_STATUS.UNKNOWN,
    committedStatus: SCORM_1_2_LESSON_STATUS.INCOMPLETE,
    expectedStatus: SCORM_1_2_LESSON_STATUS.COMPLETED,
  },
  {
    storedStatus: SCORM_1_2_LESSON_STATUS.COMPLETED,
    storedSuccessStatus: SCORM_SUCCESS_STATUS.UNKNOWN,
    committedStatus: SCORM_1_2_LESSON_STATUS.FAILED,
    expectedStatus: SCORM_1_2_LESSON_STATUS.COMPLETED,
  },
  {
    storedStatus: SCORM_1_2_LESSON_STATUS.PASSED,
    storedSuccessStatus: SCORM_SUCCESS_STATUS.PASSED,
    committedStatus: SCORM_1_2_LESSON_STATUS.COMPLETED,
    expectedStatus: SCORM_1_2_LESSON_STATUS.PASSED,
  },
  {
    storedStatus: SCORM_1_2_LESSON_STATUS.COMPLETED,
    storedSuccessStatus: SCORM_SUCCESS_STATUS.UNKNOWN,
    committedStatus: SCORM_1_2_LESSON_STATUS.PASSED,
    expectedStatus: SCORM_1_2_LESSON_STATUS.PASSED,
  },
] as const;
