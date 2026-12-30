import { SUPPORTED_LANGUAGES } from "@repo/shared";

export const DUPLICATING_ACTORS = {
  ADMIN: "an admin",
  CONTENT_CREATOR: "a content creator",
  STUDENT: "a student",
} as const;

export const SOURCE_COURSE_AUTHORS = {
  ACTOR: "their own",
  OTHER_USER: "someone else's",
} as const;

export type DuplicatingActor = (typeof DUPLICATING_ACTORS)[keyof typeof DUPLICATING_ACTORS];
export type SourceCourseAuthor = (typeof SOURCE_COURSE_AUTHORS)[keyof typeof SOURCE_COURSE_AUTHORS];

export const ALLOWED_DUPLICATION_CASES = [
  { actor: DUPLICATING_ACTORS.ADMIN, author: SOURCE_COURSE_AUTHORS.OTHER_USER },
  { actor: DUPLICATING_ACTORS.CONTENT_CREATOR, author: SOURCE_COURSE_AUTHORS.ACTOR },
];

export const REFUSED_DUPLICATION_CASES = [
  {
    actor: DUPLICATING_ACTORS.CONTENT_CREATOR,
    author: SOURCE_COURSE_AUTHORS.OTHER_USER,
    message: "courseDuplication.error.manageAccessRequired",
  },
  {
    actor: DUPLICATING_ACTORS.STUDENT,
    author: SOURCE_COURSE_AUTHORS.OTHER_USER,
    message: "auth.error.missingPermission",
  },
];

export const LEARNER_RECORDS = {
  ENROLLMENT: "enrollments",
  LESSON_PROGRESS: "lesson progress",
  CERTIFICATE: "certificates",
  LEARNING_PATH_MEMBERSHIP: "learning path membership",
} as const;

export type LearnerRecord = (typeof LEARNER_RECORDS)[keyof typeof LEARNER_RECORDS];

export const LEARNER_RECORD_CASES = Object.values(LEARNER_RECORDS).map((learnerRecord) => ({
  learnerRecord,
}));

export const TRANSLATED_SOURCE_COURSE = {
  availableLocales: [SUPPORTED_LANGUAGES.EN, SUPPORTED_LANGUAGES.PL, SUPPORTED_LANGUAGES.DE],
  title: {
    [SUPPORTED_LANGUAGES.EN]: "Workplace safety",
    [SUPPORTED_LANGUAGES.PL]: "Bezpieczeństwo pracy",
    [SUPPORTED_LANGUAGES.DE]: "Arbeitssicherheit",
  },
  expectedCopyTitle: {
    [SUPPORTED_LANGUAGES.EN]: "Workplace safety (Copy)",
    [SUPPORTED_LANGUAGES.PL]: "Bezpieczeństwo pracy (Kopia)",
    [SUPPORTED_LANGUAGES.DE]: "Arbeitssicherheit (Kopie)",
  },
};
