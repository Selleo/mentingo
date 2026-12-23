import { expect, describe, it } from "vitest";

import i18next from "~/utils/mocks/i18next.mock";

import { makeChapter, makeCourse, makeLesson } from "../courseTestFactories";
import {
  getAnswers as getFillInTheBlanksDndAnswers,
  getCompletedAnswers as getCompletedFillInTheBlanksDndAnswers,
} from "../Question/FillInTheBlanks/dnd/FillInTheBlanksDnd";
import { QuizFormSchema } from "../schemas";
import { LESSON_OUTLINE_STATES, LESSON_PROGRESS_STATUSES } from "../types";
import {
  findFirstInProgressLessonId,
  findFirstLessonIdForCompletedCourse,
  findFirstNonCompletedLessonId,
  findFirstNotStartedLessonId,
  getDraftQuizAnswers,
  getEmptyQuizAnswers,
  getLessonOutlineState,
  getLessonPosition,
  getRequiredMatchingAnswerCounts,
  getUserAnswers,
  isNextBlocked,
  isPreviousBlocked,
  isResumableLessonStatus,
  parseQuizFormData,
} from "../utils";

import type { GetCourseResponse } from "~/api/generated-api";
import type { QuizForm } from "~/modules/Courses/Lesson/types";

describe("findFirstNotStartedLessonId", () => {
  it("returns the first not started lesson id", () => {
    const courseData = {
      chapters: [
        {
          lessons: [
            {
              id: "1665722f-9dbe-48ca-8625-1669d92b9972",
              status: "not_started",
            },
            {
              id: "805eca43-9162-4e19-b3f6-e2506b79f531",
              status: "not_started",
            },
          ],
        },
      ],
    } as GetCourseResponse["data"];
    const firstLessonId = findFirstNotStartedLessonId(courseData);
    expect(firstLessonId).toBe("1665722f-9dbe-48ca-8625-1669d92b9972");
  });

  it("returns undefined if no not started lesson exists", () => {
    const courseData = {
      chapters: [
        {
          lessons: [
            {
              id: "1665722f-9dbe-48ca-8625-1669d92b9972",
              status: "completed",
            },
            {
              id: "805eca43-9162-4e19-b3f6-e2506b79f531",
              status: "completed",
            },
          ],
        },
      ],
    } as GetCourseResponse["data"];
    const firstLessonId = findFirstNotStartedLessonId(courseData);
    expect(firstLessonId).toBe(undefined);
  });

  it("returns undefined for empty chapters", () => {
    const courseData = {
      chapters: [],
    } as unknown as GetCourseResponse["data"];
    const firstLessonId = findFirstNotStartedLessonId(courseData);
    expect(firstLessonId).toBe(undefined);
  });
});

describe("findFirstInProgressLessonId", () => {
  it("returns the first in progress lesson id", () => {
    const courseData = {
      chapters: [
        {
          lessons: [
            {
              id: "1665722f-9dbe-48ca-8625-1669d92b9972",
              status: "in_progress",
            },
            {
              id: "805eca43-9162-4e19-b3f6-e2506b79f531",
              status: "not_started",
            },
          ],
        },
      ],
    } as GetCourseResponse["data"];

    const firstLessonId = findFirstInProgressLessonId(courseData);
    expect(firstLessonId).toBe("1665722f-9dbe-48ca-8625-1669d92b9972");
  });

  it("returns undefined if no in progress lesson exists", () => {
    const courseData = {
      chapters: [
        {
          lessons: [
            {
              id: "1665722f-9dbe-48ca-8625-1669d92b9972",
              status: "completed",
            },
            {
              id: "805eca43-9162-4e19-b3f6-e2506b79f531",
              status: "completed",
            },
          ],
        },
      ],
    } as GetCourseResponse["data"];
    const firstLessonId = findFirstInProgressLessonId(courseData);
    expect(firstLessonId).toBe(undefined);
  });

  it("returns undefined for empty chapters", () => {
    const courseData = {
      chapters: [],
    } as unknown as GetCourseResponse["data"];
    const firstLessonId = findFirstInProgressLessonId(courseData);
    expect(firstLessonId).toBe(undefined);
  });
});

describe("failed quiz lessons", () => {
  const course = makeCourse({
    chapters: [
      makeChapter({
        lessons: [
          makeLesson({ id: "passed", status: "completed" }),
          makeLesson({ id: "failed", type: "quiz", status: "failed" }),
          makeLesson({ id: "next", status: "not_started" }),
        ],
      }),
    ],
  });

  it("resumes a failed quiz like an in-progress lesson", () => {
    expect(findFirstInProgressLessonId(course)).toBe("failed");
    expect(findFirstNonCompletedLessonId(course)).toBe("failed");
  });

  it("does not treat a failed quiz as completed", () => {
    expect(findFirstLessonIdForCompletedCourse(course)).toBeUndefined();
  });
  it("resumes only in-progress and failed lessons", () => {
    const resumableStatuses =
      Object.values(LESSON_PROGRESS_STATUSES).filter(isResumableLessonStatus);

    expect(resumableStatuses).toEqual([
      LESSON_PROGRESS_STATUSES.IN_PROGRESS,
      LESSON_PROGRESS_STATUSES.FAILED,
    ]);
  });
});

describe("findFirstNonCompletedLessonId", () => {
  it("returns the first in-progress or not-started lesson in course order", () => {
    const courseData = {
      chapters: [
        {
          lessons: [
            {
              id: "1665722f-9dbe-48ca-8625-1669d92b9972",
              status: "completed",
            },
            {
              id: "805eca43-9162-4e19-b3f6-e2506b79f531",
              status: "in_progress",
            },
          ],
        },
        {
          lessons: [
            {
              id: "d3d82d8c-b16a-42f3-9d8f-9ea2ea1998e6",
              status: "not_started",
            },
          ],
        },
      ],
    } as GetCourseResponse["data"];

    const firstLessonId = findFirstNonCompletedLessonId(courseData);

    expect(firstLessonId).toBe("805eca43-9162-4e19-b3f6-e2506b79f531");
  });

  it("skips blocked lessons when choosing the next target", () => {
    const courseData = {
      chapters: [
        {
          lessons: [
            {
              id: "1665722f-9dbe-48ca-8625-1669d92b9972",
              status: "completed",
            },
            {
              id: "805eca43-9162-4e19-b3f6-e2506b79f531",
              status: "blocked",
            },
            {
              id: "d3d82d8c-b16a-42f3-9d8f-9ea2ea1998e6",
              status: "not_started",
            },
          ],
        },
      ],
    } as GetCourseResponse["data"];

    const firstLessonId = findFirstNonCompletedLessonId(courseData);

    expect(firstLessonId).toBe("d3d82d8c-b16a-42f3-9d8f-9ea2ea1998e6");
  });

  it("returns undefined when only completed or blocked lessons exist", () => {
    const courseData = {
      chapters: [
        {
          lessons: [
            {
              id: "1665722f-9dbe-48ca-8625-1669d92b9972",
              status: "completed",
            },
            {
              id: "805eca43-9162-4e19-b3f6-e2506b79f531",
              status: "blocked",
            },
          ],
        },
      ],
    } as GetCourseResponse["data"];

    const firstLessonId = findFirstNonCompletedLessonId(courseData);

    expect(firstLessonId).toBe(undefined);
  });

  it("returns undefined for empty chapters", () => {
    const courseData = {
      chapters: [],
    } as unknown as GetCourseResponse["data"];

    const firstLessonId = findFirstNonCompletedLessonId(courseData);

    expect(firstLessonId).toBe(undefined);
  });
});

describe("findFirstLessonIdForCompletedCourse", () => {
  it("returns the first lesson id when every lesson is completed", () => {
    const courseData = {
      chapters: [
        {
          lessons: [
            {
              id: "1665722f-9dbe-48ca-8625-1669d92b9972",
              status: "completed",
            },
            {
              id: "805eca43-9162-4e19-b3f6-e2506b79f531",
              status: "completed",
            },
          ],
        },
      ],
    } as GetCourseResponse["data"];

    const firstLessonId = findFirstLessonIdForCompletedCourse(courseData);

    expect(firstLessonId).toBe("1665722f-9dbe-48ca-8625-1669d92b9972");
  });

  it("returns undefined when any lesson is not completed", () => {
    const courseData = {
      chapters: [
        {
          lessons: [
            {
              id: "1665722f-9dbe-48ca-8625-1669d92b9972",
              status: "completed",
            },
            {
              id: "805eca43-9162-4e19-b3f6-e2506b79f531",
              status: "blocked",
            },
          ],
        },
      ],
    } as GetCourseResponse["data"];

    const firstLessonId = findFirstLessonIdForCompletedCourse(courseData);

    expect(firstLessonId).toBe(undefined);
  });

  it("returns undefined for empty chapters", () => {
    const courseData = {
      chapters: [],
    } as unknown as GetCourseResponse["data"];

    const firstLessonId = findFirstLessonIdForCompletedCourse(courseData);

    expect(firstLessonId).toBe(undefined);
  });
});

describe("isNextBlocked", () => {
  describe("when on last lesson", () => {
    it("returns true when next chapter is paid and user is not enrolled", () => {
      const data = {
        currentLessonIndex: 0,
        totalLessons: 1,
        isNextChapterFreemium: false,
        isEnrolled: false,
      };

      const { currentLessonIndex, totalLessons, isNextChapterFreemium, isEnrolled } = data;
      const nextBlocked = isNextBlocked(
        currentLessonIndex,
        totalLessons,
        isNextChapterFreemium ?? false,
        isEnrolled,
        true,
      );
      expect(nextBlocked).toBe(true);
    });

    it("returns true when next chapter is paid and user is not enrolled (second case)", () => {
      const data = {
        currentLessonIndex: 4,
        totalLessons: 5,
        isNextChapterFreemium: false,
        isEnrolled: false,
      };

      const { currentLessonIndex, totalLessons, isNextChapterFreemium, isEnrolled } = data;
      const nextBlocked = isNextBlocked(
        currentLessonIndex,
        totalLessons,
        isNextChapterFreemium ?? false,
        isEnrolled,
        true,
      );
      expect(nextBlocked).toBe(true);
    });

    it("returns false when next chapter is freemium", () => {
      const data = {
        currentLessonIndex: 0,
        totalLessons: 1,
        isNextChapterFreemium: true,
        isEnrolled: false,
      };

      const { currentLessonIndex, totalLessons, isNextChapterFreemium, isEnrolled } = data;
      const nextBlocked = isNextBlocked(
        currentLessonIndex,
        totalLessons,
        isNextChapterFreemium ?? false,
        isEnrolled,
        false,
      );
      expect(nextBlocked).toBe(false);
    });

    it("returns false when user is enrolled", () => {
      const data = {
        currentLessonIndex: 0,
        totalLessons: 1,
        isNextChapterFreemium: false,
        isEnrolled: true,
      };
      const { currentLessonIndex, totalLessons, isNextChapterFreemium, isEnrolled } = data;
      const nextBlocked = isNextBlocked(
        currentLessonIndex,
        totalLessons,
        isNextChapterFreemium ?? false,
        isEnrolled,
        false,
      );
      expect(nextBlocked).toBe(false);
    });
  });

  describe("when not on last lesson", () => {
    it("returns false regardless of chapter or enrollment status", () => {
      const data = {
        currentLessonIndex: 1,
        totalLessons: 3,
        isNextChapterFreemium: false,
        isEnrolled: false,
      };
      const { currentLessonIndex, totalLessons, isNextChapterFreemium, isEnrolled } = data;
      const nextBlocked = isNextBlocked(
        currentLessonIndex,
        totalLessons,
        isNextChapterFreemium ?? false,
        isEnrolled,
        false,
      );
      expect(nextBlocked).toBe(false);
    });
  });

  describe("when no lessons exist", () => {
    it("returns false when totalLessons is 0", () => {
      const data = {
        currentLessonIndex: 0,
        totalLessons: 0,
        isNextChapterFreemium: false,
        isEnrolled: false,
      };
      const { currentLessonIndex, totalLessons, isNextChapterFreemium, isEnrolled } = data;
      const nextBlocked = isNextBlocked(
        currentLessonIndex,
        totalLessons,
        isNextChapterFreemium ?? false,
        isEnrolled,
        false,
      );
      expect(nextBlocked).toBe(false);
    });
  });
});

describe("isPreviousBlocked", () => {
  describe("when on first lesson", () => {
    it("returns true when previous chapter is paid and user is not enrolled", () => {
      const data = {
        currentLessonIndex: 0,
        totalLessons: 1,
        isPrevChapterFreemium: false,
        isEnrolled: false,
      };
      const { currentLessonIndex, isPrevChapterFreemium, isEnrolled } = data;
      const previousBlocked = isPreviousBlocked(
        currentLessonIndex,
        isPrevChapterFreemium ?? false,
        isEnrolled,
      );
      expect(previousBlocked).toBe(true);
    });

    it("returns false when previous chapter is freemium", () => {
      const data = {
        currentLessonIndex: 0,
        totalLessons: 1,
        isPrevChapterFreemium: true,
        isEnrolled: false,
      };
      const { currentLessonIndex, isPrevChapterFreemium, isEnrolled } = data;
      const previousBlocked = isPreviousBlocked(
        currentLessonIndex,
        isPrevChapterFreemium ?? false,
        isEnrolled,
      );
      expect(previousBlocked).toBe(false);
    });

    it("returns false when user is enrolled", () => {
      const data = {
        currentLessonIndex: 0,
        totalLessons: 1,
        isPrevChapterFreemium: false,
        isEnrolled: true,
      };
      const { currentLessonIndex, isPrevChapterFreemium, isEnrolled } = data;
      const previousBlocked = isPreviousBlocked(
        currentLessonIndex,
        isPrevChapterFreemium ?? false,
        isEnrolled,
      );
      expect(previousBlocked).toBe(false);
    });

    it("returns false when previous chapter is undefined", () => {
      const data = {
        currentLessonIndex: 0,
        totalLessons: 1,
        isPrevChapterFreemium: true,
        isEnrolled: false,
      };
      const { currentLessonIndex, isPrevChapterFreemium, isEnrolled } = data;
      const previousBlocked = isPreviousBlocked(
        currentLessonIndex,
        isPrevChapterFreemium ?? false,
        isEnrolled,
      );
      expect(previousBlocked).toBe(false);
    });
  });

  describe("when not on first lesson", () => {
    it("returns false regardless of chapter or enrollment status", () => {
      const data = {
        currentLessonIndex: 1,
        totalLessons: 2,
        isPrevChapterFreemium: false,
        isEnrolled: false,
      };
      const { currentLessonIndex, isPrevChapterFreemium, isEnrolled } = data;
      const previousBlocked = isPreviousBlocked(
        currentLessonIndex,
        isPrevChapterFreemium ?? false,
        isEnrolled,
      );
      expect(previousBlocked).toBe(false);
    });
  });
});

describe("parseQuizFormData", () => {
  it("maps fill in the blanks answers as value-only entries", () => {
    const formData: QuizForm = {
      briefResponses: {},
      detailedResponses: {},
      singleAnswerQuestions: {},
      multiAnswerQuestions: {},
      photoQuestionSingleChoice: {},
      photoQuestionMultipleChoice: {},
      trueOrFalseQuestions: {},
      fillInTheBlanksText: {
        "question-text": {
          "1": "first",
          "2": "second",
        },
      },
      fillInTheBlanksDnd: {
        "question-dnd": {
          "1": "dragged",
        },
      },
      scaleQuestions: {},
      matchingQuestions: {},
    };

    const parsed = parseQuizFormData(formData);

    expect(parsed).toEqual([
      {
        questionId: "question-text",
        answers: [{ value: "first" }, { value: "second" }],
      },
      {
        questionId: "question-dnd",
        answers: [{ value: "dragged" }],
      },
    ]);
  });
});

describe("getDraftQuizAnswers", () => {
  const questions = [
    { id: "single", type: "single_choice", options: [{ id: "s1" }, { id: "s2" }] },
    { id: "multi", type: "multiple_choice", options: [{ id: "m1" }, { id: "m2" }, { id: "m3" }] },
    { id: "tf", type: "true_or_false", options: [{ id: "t1" }, { id: "t2" }] },
    { id: "brief", type: "brief_response", options: [] },
    { id: "detailed", type: "detailed_response", options: [] },
    { id: "match", type: "matching", options: [{ id: "p1" }, { id: "p2" }] },
  ] as unknown as NonNullable<
    import("~/api/generated-api").GetLessonByIdResponse["data"]["quizDetails"]
  >["questions"];

  it("restores autosaved answers so that re-parsing yields the same draft", () => {
    const draftAnswers = [
      { questionId: "single", answers: [{ answerId: "s2" }] },
      { questionId: "multi", answers: [{ answerId: "m1" }, { answerId: "m3" }] },
      { questionId: "tf", answers: [{ answerId: "t1", value: "false" }] },
      { questionId: "brief", answers: [{ answerId: "brief", value: "short answer" }] },
      { questionId: "match", answers: [{ answerId: "p2", value: "Paris" }] },
    ];

    const form = getDraftQuizAnswers(questions, draftAnswers);

    expect(form.singleAnswerQuestions.single).toEqual({ s1: null, s2: "s2" });
    expect(form.trueOrFalseQuestions.tf).toEqual({ t1: "false", t2: null });
    expect(form.detailedResponses.detailed).toBe("");
    expect(form.matchingQuestions.match).toEqual({ p1: null, p2: "Paris" });
    expect(parseQuizFormData(form)).toEqual(
      expect.arrayContaining(draftAnswers.map((answer) => expect.objectContaining(answer))),
    );
    expect(parseQuizFormData(form)).toHaveLength(draftAnswers.length);
  });

  it("ignores answers to questions that are no longer in the quiz", () => {
    const form = getDraftQuizAnswers(questions, [
      { questionId: "removed", answers: [{ answerId: "x" }] },
    ]);

    expect(form).toEqual(getEmptyQuizAnswers(questions));
  });
});

describe("timed quiz fill in the blanks drafts", () => {
  const questions = [
    {
      id: "text-legacy",
      type: "fill_in_the_blanks_text",
      description: "A [word] B [word] C [word]",
      options: [],
    },
    {
      id: "text-markers",
      type: "fill_in_the_blanks_text",
      description: "A <blank-answer-b1> B <blank-answer-b2>",
      options: [{ id: "b1" }, { id: "b2" }],
    },
    {
      id: "dnd-markers",
      type: "fill_in_the_blanks_dnd",
      description: "A <blank-answer-d1> B <blank-answer-d2>",
      options: [{ id: "d1" }, { id: "d2" }],
    },
    {
      id: "dnd-legacy",
      type: "fill_in_the_blanks_dnd",
      description: "A [word] B [word]",
      options: [],
    },
  ] as unknown as NonNullable<
    import("~/api/generated-api").GetLessonByIdResponse["data"]["quizDetails"]
  >["questions"];

  const roundTrip = (form: QuizForm) => getDraftQuizAnswers(questions, parseQuizFormData(form));

  it("keeps partially filled legacy text blanks in their positions", () => {
    const form = getEmptyQuizAnswers(questions);
    form.fillInTheBlanksText["text-legacy"] = { "1": null, "2": "second", "3": null };

    expect(parseQuizFormData(form)).toEqual([
      { questionId: "text-legacy", answers: [{ value: "" }, { value: "second" }] },
    ]);
    expect(roundTrip(form).fillInTheBlanksText["text-legacy"]).toEqual({
      "1": "",
      "2": "second",
      "3": null,
    });
  });

  it("restores marker-based text and drag-and-drop blanks by blank id", () => {
    const form = getEmptyQuizAnswers(questions);
    form.fillInTheBlanksText["text-markers"] = { b1: null, b2: "two" };
    form.fillInTheBlanksDnd["dnd-markers"] = { d1: null, d2: "word-option" };

    const restored = roundTrip(form);

    expect(restored.fillInTheBlanksText["text-markers"]).toEqual({ b1: null, b2: "two" });
    expect(restored.fillInTheBlanksDnd["dnd-markers"]).toEqual({ d1: null, d2: "word-option" });
  });

  it("does not send empty drag-and-drop values for legacy blanks", () => {
    const form = getEmptyQuizAnswers(questions);
    form.fillInTheBlanksDnd["dnd-legacy"] = { "1": "first", "2": null };

    expect(roundTrip(form).fillInTheBlanksDnd["dnd-legacy"]).toEqual({ "1": "first", "2": null });
  });
});

describe("parseQuizFormData open responses", () => {
  it("leaves out empty brief and detailed responses", () => {
    const form = getEmptyQuizAnswers([]);
    form.briefResponses = { brief: "", answered: "yes" };
    form.detailedResponses = { detailed: "" };

    expect(parseQuizFormData(form)).toEqual([
      { questionId: "answered", answers: [{ answerId: "answered", value: "yes" }] },
    ]);
  });
});

describe("fill in the blanks text mapping", () => {
  it("creates only as many fields as [word] placeholders for empty answers", () => {
    const questions = [
      {
        id: "question-text",
        type: "fill_in_the_blanks_text",
        description: "I [word] to the park every day.",
        options: [{ id: "o1" }, { id: "o2" }],
      },
    ] as unknown as NonNullable<
      import("~/api/generated-api").GetLessonByIdResponse["data"]["quizDetails"]
    >["questions"];

    const emptyAnswers = getEmptyQuizAnswers(questions);

    expect(emptyAnswers.fillInTheBlanksText["question-text"]).toEqual({
      "1": null,
    });
  });

  it("creates user answers only for rendered placeholders", () => {
    const questions = [
      {
        id: "question-text",
        type: "fill_in_the_blanks_text",
        description: "I [word] to the park every day.",
        options: [
          { id: "o1", studentAnswer: "go" },
          { id: "o2", studentAnswer: "walk" },
        ],
      },
    ] as unknown as NonNullable<
      import("~/api/generated-api").GetLessonByIdResponse["data"]["quizDetails"]
    >["questions"];

    const userAnswers = getUserAnswers(questions);

    expect(userAnswers.fillInTheBlanksText["question-text"]).toEqual({
      "1": "go",
    });
  });

  it("uses blank answer ids from rendered placeholders", () => {
    const questions = [
      {
        id: "question-text",
        type: "fill_in_the_blanks_text",
        description: "I <blank-answer-o2> to the <blank-answer-o1> every day.",
        options: [
          { id: "o1", studentAnswer: "park" },
          { id: "o2", studentAnswer: "go" },
        ],
      },
    ] as unknown as NonNullable<
      import("~/api/generated-api").GetLessonByIdResponse["data"]["quizDetails"]
    >["questions"];

    expect(getEmptyQuizAnswers(questions).fillInTheBlanksText["question-text"]).toEqual({
      o2: null,
      o1: null,
    });
    expect(getUserAnswers(questions).fillInTheBlanksText["question-text"]).toEqual({
      o2: "go",
      o1: "park",
    });
  });

  it("submits fill in the blanks values with answer ids when present", () => {
    const formData: QuizForm = {
      briefResponses: {},
      detailedResponses: {},
      singleAnswerQuestions: {},
      multiAnswerQuestions: {},
      photoQuestionSingleChoice: {},
      photoQuestionMultipleChoice: {},
      trueOrFalseQuestions: {},
      fillInTheBlanksText: {
        "question-text": {
          o2: "go",
          o1: "park",
        },
      },
      fillInTheBlanksDnd: {},
      scaleQuestions: {},
      matchingQuestions: {},
    };

    const parsed = parseQuizFormData(formData);

    expect(parsed).toEqual([
      {
        questionId: "question-text",
        answers: [
          { answerId: "o2", value: "go" },
          { answerId: "o1", value: "park" },
        ],
      },
    ]);
  });
});

describe("matching mapping", () => {
  const questions = [
    {
      id: "question-matching",
      type: "matching",
      matchingTargets: ["Woof", "Meow"],
      options: [
        { id: "pair-1", studentAnswer: "Meow" },
        { id: "pair-2", studentAnswer: null },
      ],
    },
  ] as unknown as NonNullable<
    import("~/api/generated-api").GetLessonByIdResponse["data"]["quizDetails"]
  >["questions"];

  const validateMatching = (answers: Record<string, string | null>, matchingTargets: string[]) => {
    const schema = QuizFormSchema(
      i18next.t,
      getRequiredMatchingAnswerCounts([{ ...questions[0], matchingTargets }]),
    );

    return schema.safeParse({
      ...getEmptyQuizAnswers([]),
      matchingQuestions: { "question-matching": answers },
    }).success;
  };

  it("requires one answer per pair when every pair has a match", () => {
    expect(validateMatching({ "pair-1": "Meow", "pair-2": null }, ["Woof", "Meow"])).toBe(false);
    expect(validateMatching({ "pair-1": "Meow", "pair-2": "Woof" }, ["Woof", "Meow"])).toBe(true);
  });

  it("requires only as many answers as there are matches when some pairs are untranslated", () => {
    expect(validateMatching({ "pair-1": null, "pair-2": null }, ["Meow"])).toBe(false);
    expect(validateMatching({ "pair-1": "Meow", "pair-2": null }, ["Meow"])).toBe(true);
  });

  it("lets an untranslated question be submitted without answers", () => {
    expect(validateMatching({ "pair-1": null, "pair-2": null }, [])).toBe(true);
    expect(
      parseQuizFormData({
        ...getEmptyQuizAnswers([]),
        matchingQuestions: { "question-matching": {} },
      }),
    ).toEqual([{ questionId: "question-matching", answers: [] }]);
    expect(
      parseQuizFormData({
        ...getEmptyQuizAnswers([]),
        matchingQuestions: { "question-matching": { "pair-1": null, "pair-2": null } },
      }),
    ).toEqual([{ questionId: "question-matching", answers: [] }]);
  });

  it("prepares one answer per pair", () => {
    expect(getEmptyQuizAnswers(questions).matchingQuestions["question-matching"]).toEqual({
      "pair-1": null,
      "pair-2": null,
    });
    expect(getUserAnswers(questions).matchingQuestions["question-matching"]).toEqual({
      "pair-1": "Meow",
      "pair-2": null,
    });
  });

  it("submits the selected match for each answered pair", () => {
    const parsed = parseQuizFormData({
      ...getEmptyQuizAnswers([]),
      matchingQuestions: { "question-matching": { "pair-1": "Meow", "pair-2": "Woof" } },
    });

    expect(parsed).toEqual([
      {
        questionId: "question-matching",
        answers: [
          { answerId: "pair-1", value: "Meow" },
          { answerId: "pair-2", value: "Woof" },
        ],
      },
    ]);
  });
});

describe("fill in the blanks drag-and-drop mapping", () => {
  it("keeps duplicate word options as separate draggable answers", () => {
    const answers = getFillInTheBlanksDndAnswers([
      {
        id: "o1",
        optionText: "same",
        displayOrder: 1,
        isCorrect: null,
        isStudentAnswer: null,
        studentAnswer: null,
      },
      {
        id: "o2",
        optionText: "same",
        displayOrder: 2,
        isCorrect: null,
        isStudentAnswer: null,
        studentAnswer: null,
      },
    ]);

    expect(answers).toHaveLength(2);
    expect(answers.map(({ id, value }) => ({ id, value }))).toEqual([
      { id: "o1", value: "same" },
      { id: "o2", value: "same" },
    ]);
  });

  it("shows the learner's own words in completed blanks and returns unused words to the bank", () => {
    const answers = getCompletedFillInTheBlanksDndAnswers(
      [
        {
          id: "o1",
          optionText: "Stop",
          displayOrder: 1,
          isCorrect: false,
          isStudentAnswer: false,
          studentAnswer: "Report",
        },
        {
          id: "o2",
          optionText: "Report",
          displayOrder: 2,
          isCorrect: false,
          isStudentAnswer: true,
          studentAnswer: "Continue",
        },
        {
          id: "o3",
          optionText: "Continue",
          displayOrder: 3,
          isCorrect: false,
          isStudentAnswer: true,
          studentAnswer: null,
        },
      ],
      ["o1", "o2"],
      2,
    );

    expect(
      answers.map(({ blankId, value, isCorrect, isStudentAnswer }) => ({
        blankId,
        value,
        isCorrect,
        isStudentAnswer,
      })),
    ).toEqual([
      { blankId: "blank:o1", value: "Report", isCorrect: false, isStudentAnswer: true },
      { blankId: "blank:o2", value: "Continue", isCorrect: false, isStudentAnswer: true },
      { blankId: "blank_preset", value: "Stop", isCorrect: false, isStudentAnswer: false },
    ]);
  });

  it("leaves blanks the learner skipped empty instead of filling in the correct word", () => {
    const answers = getCompletedFillInTheBlanksDndAnswers(
      [
        {
          id: "o1",
          optionText: "Stop",
          displayOrder: 1,
          isCorrect: true,
          isStudentAnswer: true,
          studentAnswer: "Stop",
        },
        {
          id: "o2",
          optionText: "Report",
          displayOrder: 2,
          isCorrect: false,
          isStudentAnswer: false,
          studentAnswer: null,
        },
      ],
      ["o1", "o2"],
      2,
    );

    expect(answers.map(({ blankId, value }) => ({ blankId, value }))).toEqual([
      { blankId: "blank:o1", value: "Stop" },
      { blankId: "blank_preset", value: "Report" },
    ]);
  });
});

describe("getLessonOutlineState", () => {
  it.each([
    [LESSON_PROGRESS_STATUSES.COMPLETED, LESSON_OUTLINE_STATES.DONE],
    [LESSON_PROGRESS_STATUSES.IN_PROGRESS, LESSON_OUTLINE_STATES.CURRENT],
    [LESSON_PROGRESS_STATUSES.AWAITING_REVIEW, LESSON_OUTLINE_STATES.CURRENT],
    [LESSON_PROGRESS_STATUSES.NOT_STARTED, LESSON_OUTLINE_STATES.TODO],
    [LESSON_PROGRESS_STATUSES.FAILED, LESSON_OUTLINE_STATES.TODO],
    [LESSON_PROGRESS_STATUSES.BLOCKED, LESSON_OUTLINE_STATES.LOCKED],
  ])("maps %s to %s", (status, outlineState) => {
    expect(getLessonOutlineState(status)).toBe(outlineState);
  });
});

describe("getLessonPosition", () => {
  const chapters = [
    makeChapter({
      id: "chapter-1",
      displayOrder: 1,
      lessons: [
        makeLesson({ id: "intro", title: "Intro" }),
        makeLesson({ id: "basics", title: "Basics" }),
      ],
    }),
    makeChapter({
      id: "chapter-2",
      displayOrder: 2,
      lessons: [makeLesson({ id: "practice", title: "Practice" })],
    }),
  ];

  it("gives the chapter number and the place in the chapter", () => {
    expect(getLessonPosition(chapters, "basics")).toMatchObject({
      chapterNumber: 1,
      lessonNumber: 2,
      lessonTotal: 2,
      lesson: { title: "Basics" },
    });
    expect(getLessonPosition(chapters, "practice")).toMatchObject({
      chapterNumber: 2,
      lessonNumber: 1,
      lessonTotal: 1,
    });
  });

  it("returns null for a lesson outside the course", () => {
    expect(getLessonPosition(chapters, "missing")).toBeNull();
  });
});
