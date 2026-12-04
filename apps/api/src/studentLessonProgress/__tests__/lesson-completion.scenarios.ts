import { COURSE_PROGRESS_STATUSES, LESSON_TYPES } from "@repo/shared";

export const PROGRESS_EVENT_TYPES = {
  LESSON_COMPLETED: "LessonCompletedEvent",
  CHAPTER_FINISHED: "UserChapterFinishedEvent",
  COURSE_COMPLETED: "CourseCompletedEvent",
  COURSE_FINISHED: "UserCourseFinishedEvent",
} as const;

export const PROGRESS_EVENT_TYPE_LIST = Object.values(PROGRESS_EVENT_TYPES);

export const COURSE_PROGRESS_CASES = [
  {
    situation: "another lesson of the chapter is still open",
    chapterLessonTypes: [[LESSON_TYPES.CONTENT, LESSON_TYPES.CONTENT]],
    expectedChapters: [{ completedLessonCount: 1, isCompleted: false }],
    expectedCourse: { progress: COURSE_PROGRESS_STATUSES.IN_PROGRESS, finishedChapterCount: 0 },
    expectedEventCounts: {
      [PROGRESS_EVENT_TYPES.LESSON_COMPLETED]: 1,
      [PROGRESS_EVENT_TYPES.CHAPTER_FINISHED]: 0,
      [PROGRESS_EVENT_TYPES.COURSE_COMPLETED]: 0,
      [PROGRESS_EVENT_TYPES.COURSE_FINISHED]: 0,
    },
  },
  {
    situation: "another chapter of the course is still open",
    chapterLessonTypes: [[LESSON_TYPES.CONTENT], [LESSON_TYPES.CONTENT]],
    expectedChapters: [{ completedLessonCount: 1, isCompleted: true }],
    expectedCourse: { progress: COURSE_PROGRESS_STATUSES.IN_PROGRESS, finishedChapterCount: 1 },
    expectedEventCounts: {
      [PROGRESS_EVENT_TYPES.LESSON_COMPLETED]: 1,
      [PROGRESS_EVENT_TYPES.CHAPTER_FINISHED]: 1,
      [PROGRESS_EVENT_TYPES.COURSE_COMPLETED]: 0,
      [PROGRESS_EVENT_TYPES.COURSE_FINISHED]: 0,
    },
  },
  {
    situation: "it was the last open lesson of the course",
    chapterLessonTypes: [[LESSON_TYPES.CONTENT]],
    expectedChapters: [{ completedLessonCount: 1, isCompleted: true }],
    expectedCourse: { progress: COURSE_PROGRESS_STATUSES.COMPLETED, finishedChapterCount: 1 },
    expectedEventCounts: {
      [PROGRESS_EVENT_TYPES.LESSON_COMPLETED]: 1,
      [PROGRESS_EVENT_TYPES.CHAPTER_FINISHED]: 1,
      [PROGRESS_EVENT_TYPES.COURSE_COMPLETED]: 1,
      [PROGRESS_EVENT_TYPES.COURSE_FINISHED]: 1,
    },
  },
];

export const MISSING_COMPLETION_EVIDENCE_CASES = [
  {
    lessonType: LESSON_TYPES.QUIZ,
    expectedMessage: "studentLessonView.error.quizNotCompleted",
  },
  {
    lessonType: LESSON_TYPES.AI_MENTOR,
    expectedMessage: "studentLessonView.error.aiMentorDataRequired",
  },
];

export const AI_MENTOR_JUDGEMENTS = {
  FAILED: {
    passed: false,
    minScore: 70,
    score: 40,
    maxScore: 100,
    percentage: 40,
  },
  PASSED: {
    passed: true,
    minScore: 70,
    score: 90,
    maxScore: 100,
    percentage: 90,
  },
} as const;
