import { SUPPORTED_LANGUAGES } from "@repo/shared";

import { LESSON_TYPES } from "src/lesson/lesson.type";
import { QUESTION_TYPE } from "src/questions/schema/question.types";

import type { NiceCourseData } from "src/utils/types/test-types";

export const COURSE_VERSIONS_SEED_RANDOM_SEED = 2026_12_11;

export const COURSE_VERSIONS_SEED_COURSE = {
  title: "Workplace Safety Essentials",
  description:
    "The safety procedures every employee needs: spotting and reporting hazards, near misses and what to do in an emergency. Updated whenever the procedures change.",
  category: "Compliance",
} as const;

/** When each version went out, counted back from the day the seed runs. */
export const COURSE_VERSIONS_SEED_DAYS_AGO = {
  FIRST_VERSION_PUBLISHED: 120,
  WORDING_FIX_PUBLISHED: 90,
  SECOND_VERSION_PUBLISHED: 20,
} as const;

const REPORTING_HAZARDS_BEFORE =
  "<p>If you see a hazard, tell your manager as soon as posible. Write down where it is and what you saw.</p>";

const REPORTING_HAZARDS_AFTER =
  "<p>If you see a hazard, tell your manager as soon as possible and log it in the safety register. Note where it is, what you saw and whether anyone was hurt.</p>";

export const COURSE_VERSIONS_SEED_WORDING_FIX = {
  lessonTitle: "Reporting hazards",
  before: REPORTING_HAZARDS_BEFORE,
  after: REPORTING_HAZARDS_AFTER,
} as const;

const whySafetyMattersLesson = {
  type: LESSON_TYPES.CONTENT,
  title: "Why safety matters",
  description:
    "<p>Most workplace accidents are preventable. This lesson explains how everyday habits keep you and your colleagues safe, and why following procedures matters even when nobody is watching.</p>",
};

const safetyBasicsQuiz = {
  type: LESSON_TYPES.QUIZ,
  title: "Safety basics check",
  description: "Check what you know about spotting and reporting hazards.",
  questions: [
    {
      type: QUESTION_TYPE.SINGLE_CHOICE,
      title: "You notice a spill in a corridor. What do you do first?",
      language: SUPPORTED_LANGUAGES.EN,
      options: [
        {
          optionText: "Walk around it and carry on",
          isCorrect: false,
          language: SUPPORTED_LANGUAGES.EN,
        },
        {
          optionText: "Make the area safe and report it",
          isCorrect: true,
          language: SUPPORTED_LANGUAGES.EN,
        },
        {
          optionText: "Wait for someone else to deal with it",
          isCorrect: false,
          language: SUPPORTED_LANGUAGES.EN,
        },
      ],
    },
  ],
};

const fireEvacuationLesson = {
  type: LESSON_TYPES.CONTENT,
  title: "Fire evacuation",
  description:
    "<p>When the alarm sounds, stop work, leave by the nearest safe exit and go to the assembly point. Never use the lifts and never go back for belongings.</p>",
};

const evacuationQuizQuestion = (assemblyPoint: string, otherPoints: string[]) => ({
  type: QUESTION_TYPE.SINGLE_CHOICE,
  title: "Where do you go when the fire alarm sounds?",
  language: SUPPORTED_LANGUAGES.EN,
  options: [
    { optionText: assemblyPoint, isCorrect: true, language: SUPPORTED_LANGUAGES.EN },
    ...otherPoints.map((point) => ({
      optionText: point,
      isCorrect: false,
      language: SUPPORTED_LANGUAGES.EN,
    })),
  ],
});

/** Version 1.0 as first published; 1.1 later fixes the wording of "Reporting hazards". */
export const COURSE_VERSIONS_SEED_FIRST_VERSION_CHAPTERS: NiceCourseData["chapters"] = [
  {
    title: "Safety basics",
    isFreemium: false,
    lessons: [
      whySafetyMattersLesson,
      {
        type: LESSON_TYPES.CONTENT,
        title: COURSE_VERSIONS_SEED_WORDING_FIX.lessonTitle,
        description: REPORTING_HAZARDS_BEFORE,
      },
      safetyBasicsQuiz,
    ],
  },
  {
    title: "Emergency procedures",
    isFreemium: false,
    lessons: [
      fireEvacuationLesson,
      {
        type: LESSON_TYPES.QUIZ,
        title: "Evacuation check",
        description: "Check that you know what to do when the alarm sounds.",
        questions: [evacuationQuizQuestion("The car park", ["The canteen", "Your desk"])],
      },
    ],
  },
];

/**
 * Version 2.0 starts from 1.1, adds "Near-miss reporting" and moves the assembly point, so a
 * learner who switches redoes those two lessons and keeps the rest.
 */
export const COURSE_VERSIONS_SEED_SECOND_VERSION_CHAPTERS: NiceCourseData["chapters"] = [
  {
    title: "Safety basics",
    isFreemium: false,
    lessons: [
      whySafetyMattersLesson,
      {
        type: LESSON_TYPES.CONTENT,
        title: COURSE_VERSIONS_SEED_WORDING_FIX.lessonTitle,
        description: REPORTING_HAZARDS_AFTER,
      },
      {
        type: LESSON_TYPES.CONTENT,
        title: "Near-miss reporting",
        description:
          "<p>A near miss is an event that could have caused harm but did not. Report every near miss in the safety register within 24 hours, so the cause can be fixed before someone gets hurt.</p>",
      },
      safetyBasicsQuiz,
    ],
  },
  {
    title: "Emergency procedures",
    isFreemium: false,
    lessons: [
      fireEvacuationLesson,
      {
        type: LESSON_TYPES.QUIZ,
        title: "Evacuation check",
        description: "Check that you know what to do when the alarm sounds.",
        questions: [
          evacuationQuizQuestion("The front lawn by the main gate", [
            "The car park",
            "The canteen",
            "Your desk",
          ]),
        ],
      },
    ],
  },
];

/** Lessons whose content 2.0 changed; a learner who switches has to do them again. */
export const COURSE_VERSIONS_SEED_LESSONS_CHANGED_IN_SECOND_VERSION = ["Evacuation check"];

export const COURSE_VERSIONS_SEED_JOURNEYS = {
  COMPLETED_FIRST_VERSION: "completed_first_version",
  IN_PROGRESS_ON_FIRST_VERSION: "in_progress_on_first_version",
  SWITCHED_TO_SECOND_VERSION: "switched_to_second_version",
  IN_PROGRESS_ON_SECOND_VERSION: "in_progress_on_second_version",
  COMPLETED_SECOND_VERSION: "completed_second_version",
  NOT_STARTED: "not_started",
} as const;

export type CourseVersionsSeedJourney =
  (typeof COURSE_VERSIONS_SEED_JOURNEYS)[keyof typeof COURSE_VERSIONS_SEED_JOURNEYS];

/** One learner per journey; they sign in with the password below. */
export const COURSE_VERSIONS_SEED_LEARNERS: Array<{
  emailKey: string;
  journey: CourseVersionsSeedJourney;
}> = [
  { emailKey: "completed-v1", journey: COURSE_VERSIONS_SEED_JOURNEYS.COMPLETED_FIRST_VERSION },
  { emailKey: "on-v1", journey: COURSE_VERSIONS_SEED_JOURNEYS.IN_PROGRESS_ON_FIRST_VERSION },
  { emailKey: "switched", journey: COURSE_VERSIONS_SEED_JOURNEYS.SWITCHED_TO_SECOND_VERSION },
  { emailKey: "on-v2", journey: COURSE_VERSIONS_SEED_JOURNEYS.IN_PROGRESS_ON_SECOND_VERSION },
  { emailKey: "completed-v2", journey: COURSE_VERSIONS_SEED_JOURNEYS.COMPLETED_SECOND_VERSION },
  { emailKey: "not-started", journey: COURSE_VERSIONS_SEED_JOURNEYS.NOT_STARTED },
];

export const COURSE_VERSIONS_SEED_LEARNER_PASSWORD = "password";
