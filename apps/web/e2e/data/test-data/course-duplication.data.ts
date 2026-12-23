import { EDIT_COURSE_PAGE_HANDLES } from "../courses/handles";

export const COURSE_DUPLICATION_DATA = {
  englishCopySuffix: "(Copy)",
  duplicationJobIdParam: "duplicationJobId",
} as const;

export const COURSE_DUPLICATION_LOCK_CASES = [
  {
    jobState: "still copying",
    state: "active",
    failedReason: null,
    shownNotice: EDIT_COURSE_PAGE_HANDLES.DUPLICATION_PROCESSING_NOTICE,
    hiddenNotice: EDIT_COURSE_PAGE_HANDLES.DUPLICATION_FAILED_NOTICE,
  },
  {
    jobState: "failed",
    state: "failed",
    failedReason: "courseDuplication.error.foreignSourceAsset",
    shownNotice: EDIT_COURSE_PAGE_HANDLES.DUPLICATION_FAILED_NOTICE,
    hiddenNotice: EDIT_COURSE_PAGE_HANDLES.DUPLICATION_PROCESSING_NOTICE,
  },
] as const;
