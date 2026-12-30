import { useEffect } from "react";

import { forgetDraftIds, openCourseEditor } from "~/api/utils/courseDraftHandoff";

/**
 * Sends writes to the course's draft only while its editor is open, and forgets the draft's IDs
 * when the editor leaves the course or the draft is gone, e.g. published from another tab.
 */
export const useCourseEditorDraftIds = (courseId: string, hasDraft: boolean | undefined) => {
  useEffect(() => openCourseEditor(courseId), [courseId]);

  useEffect(() => {
    if (hasDraft === false) forgetDraftIds(courseId);
  }, [courseId, hasDraft]);
};
