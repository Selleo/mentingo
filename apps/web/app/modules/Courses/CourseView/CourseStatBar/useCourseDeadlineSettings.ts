import { PERMISSIONS } from "@repo/shared";
import { useCallback, useEffect, useState } from "react";

import { useBulkGroupCourseEnroll } from "~/api/mutations/admin/useBulkGroupCourseEnroll";
import { useCurrentUser } from "~/api/queries";
import { useGroupsByCourseQuery } from "~/api/queries/admin/useGroupsByCourse";
import { hasAllPermissions } from "~/common/permissions/permission.utils";

import { useCourseAccessProvider } from "../../context/CourseAccessProvider";

import type { GroupDeadline } from "./DeadlineModal";
import type { SupportedLanguages } from "@repo/shared";

/**
 * Course deadline as learners see it (nearest mandatory group deadline, else the course's own),
 * plus the per-group deadline editor that managers open from the course page.
 */
export function useCourseDeadlineSettings(language: SupportedLanguages) {
  const { course, canEditCourse } = useCourseAccessProvider();
  const { data: currentUser } = useCurrentUser();
  const canManageDeadlines = hasAllPermissions(currentUser?.permissions, [
    PERMISSIONS.COURSE_ENROLLMENT,
    PERMISSIONS.GROUP_READ,
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deadlineEnabledDraft, setDeadlineEnabledDraft] = useState(Boolean(course.dueDate));
  const [groupDeadlines, setGroupDeadlines] = useState<GroupDeadline[]>([]);

  const { mutate: updateGroupDeadlines, isPending: isSaving } = useBulkGroupCourseEnroll(course.id);
  const { data: enrolledGroups } = useGroupsByCourseQuery(
    canEditCourse && canManageDeadlines ? course.id : "",
    language,
  );

  const groupDeadlineDueDate = enrolledGroups
    ?.filter((group) => group.isMandatory && group.dueDate)
    .map((group) => group.dueDate)
    .sort()[0];
  const deadlineDueDate = groupDeadlineDueDate ?? course.dueDate;

  const resetDraft = useCallback(() => {
    const groups = enrolledGroups ?? [];

    setGroupDeadlines(
      groups.map((group) => ({
        id: group.id,
        isMandatory: Boolean(group.isMandatory),
        name: group.name,
        deadline: group.dueDate?.slice(0, 10) ?? "",
      })),
    );
    setDeadlineEnabledDraft(groups.some((group) => Boolean(group.isMandatory && group.dueDate)));
  }, [enrolledGroups]);

  useEffect(() => {
    resetDraft();
  }, [resetDraft]);

  const openModal = () => {
    resetDraft();
    setIsModalOpen(true);
  };

  const closeModal = () => {
    resetDraft();
    setIsModalOpen(false);
  };

  const save = () => {
    updateGroupDeadlines(
      {
        groups: groupDeadlines.map((group) => ({
          id: group.id,
          isMandatory: deadlineEnabledDraft ? true : group.isMandatory,
          dueDate:
            deadlineEnabledDraft && group.deadline ? new Date(group.deadline).toISOString() : null,
        })),
      },
      {
        onSuccess: () => setIsModalOpen(false),
      },
    );
  };

  return {
    canManageDeadlines,
    deadlineDueDate,
    hasDeadline: Boolean(deadlineDueDate),
    isModalOpen: isModalOpen && canManageDeadlines,
    openModal,
    modalProps: {
      deadlineEnabledDraft,
      groupDeadlines,
      isSaving,
      onChangeGroupDeadlines: setGroupDeadlines,
      onClose: closeModal,
      onSave: save,
      onToggleDeadline: setDeadlineEnabledDraft,
    },
  };
}
