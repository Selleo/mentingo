import type { CurrentUserType } from "src/common/types/current-user.type";

export const LEARNER: CurrentUserType = {
  userId: "learner",
  tenantId: "tenant",
  email: "learner@example.test",
  roleSlugs: [],
  permissions: [],
};

export const LEARNER_ATTEMPT_CONTEXT = {
  studentId: LEARNER.userId,
  packageId: "package",
  scoId: "sco",
  lessonId: "lesson",
  courseId: "course",
  scoLessonId: "lesson",
  completedAt: null,
};

export const LEARNER_COMMIT_BODY = {
  attemptId: "attempt",
  packageId: "package",
  scoId: "sco",
  lessonId: "lesson",
  courseId: "course",
  values: { "cmi.core.lesson_status": "completed" },
};

export const FOREIGN_ATTEMPT_CONTEXTS = [
  { reason: "belongs to another learner", contextOverride: { studentId: "someone-else" } },
  { reason: "was started for another SCO", contextOverride: { scoId: "other-sco" } },
  { reason: "belongs to another course", contextOverride: { courseId: "other-course" } },
  {
    reason: "references a SCO from another lesson",
    contextOverride: { scoLessonId: "other-lesson" },
  },
] as const;
