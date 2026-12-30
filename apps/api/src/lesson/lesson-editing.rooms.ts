export const lessonEditingRoom = (tenantId: string, lessonId: string) =>
  `lesson-editing:${tenantId}:${lessonId}`;

export const courseEditingRoom = (tenantId: string, courseId: string) =>
  `course-editing:${tenantId}:${courseId}`;
