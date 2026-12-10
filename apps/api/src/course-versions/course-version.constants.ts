export const INITIAL_COURSE_VERSION_NUMBER = {
  MAJOR: 1,
  MINOR: 0,
} as const;

/** Who a course's content is read for; each audience sees a different version of the course. */
export const COURSE_VERSION_AUDIENCES = {
  LEARNER: "learner",
  PUBLISHED: "published",
  AUTHORING: "authoring",
} as const;
