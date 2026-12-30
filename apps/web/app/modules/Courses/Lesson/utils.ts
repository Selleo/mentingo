import { t } from "i18next";
import { find, flatMap } from "lodash-es";
import { match } from "ts-pattern";

import { QuestionType } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";
import {
  LESSON_OUTLINE_STATES,
  LESSON_PROGRESS_STATUSES,
  type LessonOutlineState,
  type ProgressStatus,
  type QuizForm,
} from "~/modules/Courses/Lesson/types";
import { getBlankAnswerIds, getBlankCount } from "~/utils/blankAnswerMarkers";

import type {
  GetCourseResponse,
  EvaluationQuizBody,
  GetLessonByIdResponse,
} from "~/api/generated-api";

type Questions = NonNullable<GetLessonByIdResponse["data"]["quizDetails"]>["questions"];

type AnswersMap = Record<string, Record<string, string | null>>;
type OpenAnswersMap = Record<string, string>;

export const getUserAnswers = (questions: Questions): QuizForm => {
  const groupedQuestions = groupQuestionsByType(questions);

  return {
    singleAnswerQuestions: prepareOptionAnswers(groupedQuestions.single_choice),
    multiAnswerQuestions: prepareOptionAnswers(groupedQuestions.multiple_choice),
    trueOrFalseQuestions: prepareOptionAnswers(groupedQuestions.true_or_false),
    photoQuestionSingleChoice: prepareOptionAnswers(groupedQuestions.photo_question_single_choice),
    photoQuestionMultipleChoice: prepareOptionAnswers(
      groupedQuestions.photo_question_multiple_choice,
    ),
    fillInTheBlanksText: prepareOptionAnswers(groupedQuestions.fill_in_the_blanks_text),
    fillInTheBlanksDnd: prepareOptionAnswers(groupedQuestions.fill_in_the_blanks_dnd),
    briefResponses: prepareOpenAnswers(groupedQuestions.brief_response),
    detailedResponses: prepareOpenAnswers(groupedQuestions.detailed_response),
    scaleQuestions: prepareOptionAnswers(groupedQuestions.scale_1_5),
    matchingQuestions: prepareMatchingAnswers(groupedQuestions.matching),
  } as const;
};

export const getEmptyQuizAnswers = (questions: Questions): QuizForm => {
  const groupedQuestions = groupQuestionsByType(questions);

  return {
    singleAnswerQuestions: prepareEmptyOptionAnswers(groupedQuestions.single_choice),
    multiAnswerQuestions: prepareEmptyOptionAnswers(groupedQuestions.multiple_choice),
    trueOrFalseQuestions: prepareEmptyOptionAnswers(groupedQuestions.true_or_false),
    photoQuestionSingleChoice: prepareEmptyOptionAnswers(
      groupedQuestions.photo_question_single_choice,
    ),
    photoQuestionMultipleChoice: prepareEmptyOptionAnswers(
      groupedQuestions.photo_question_multiple_choice,
    ),
    fillInTheBlanksText: prepareEmptyOptionAnswers(groupedQuestions.fill_in_the_blanks_text),
    fillInTheBlanksDnd: prepareEmptyOptionAnswers(groupedQuestions.fill_in_the_blanks_dnd),
    briefResponses: prepareEmptyOpenAnswers(groupedQuestions.brief_response),
    detailedResponses: prepareEmptyOpenAnswers(groupedQuestions.detailed_response),
    scaleQuestions: prepareEmptyOptionAnswers(groupedQuestions.scale_1_5),
    matchingQuestions: prepareEmptyOptionAnswers(groupedQuestions.matching),
  };
};

const groupQuestionsByType = (questions: Questions) => {
  return {
    single_choice: questions.filter(({ type }) => type === "single_choice"),
    multiple_choice: questions.filter(({ type }) => type === "multiple_choice"),
    true_or_false: questions.filter(({ type }) => type === "true_or_false"),
    photo_question_single_choice: questions.filter(
      ({ type }) => type === "photo_question_single_choice",
    ),
    photo_question_multiple_choice: questions.filter(
      ({ type }) => type === "photo_question_multiple_choice",
    ),
    fill_in_the_blanks_text: questions.filter(({ type }) => type === "fill_in_the_blanks_text"),
    fill_in_the_blanks_dnd: questions.filter(({ type }) => type === "fill_in_the_blanks_dnd"),
    matching: questions.filter(({ type }) => type === "matching"),
    scale_1_5: questions.filter(({ type }) => type === "scale_1_5"),
    brief_response: questions.filter(({ type }) => type === "brief_response"),
    detailed_response: questions.filter(({ type }) => type === "detailed_response"),
  };
};

/**
 * Each match can be placed once, so a question needs as many answers as it has matches to place,
 * capped at its pairs. Untranslated pairs have no match, which leaves their pair unanswerable.
 */
export const getRequiredMatchingAnswerCounts = (questions: Questions): Record<string, number> =>
  Object.fromEntries(
    questions
      .filter(({ type }) => type === QuestionType.MATCHING)
      .map((question) => {
        const matchCount = new Set(question.matchingTargets?.filter(Boolean)).size;

        return [question.id, Math.min(matchCount, question.options?.length ?? 0)];
      }),
  );

function prepareEmptyOptionAnswers(questions: Questions): AnswersMap {
  return questions.reduce((result, question) => {
    if (question.type === QuestionType.TRUE_OR_FALSE) {
      result[question.id] =
        question?.options?.reduce(
          (optionMap, option) => {
            if (option.id) {
              optionMap[option.id] = null;
            }
            return optionMap;
          },
          {} as Record<string, string | null>,
        ) || {};

      return result;
    }

    if (question.type === QuestionType.FILL_IN_THE_BLANKS_TEXT) {
      const blankAnswerIds = getBlankAnswerIds(question.description);
      const maxAnswersAmount = getBlankCount(question.description, question?.options?.length ?? 0);
      const emptyMap: Record<string, string | null> = {};
      for (let index = 0; index < maxAnswersAmount; index += 1) {
        emptyMap[blankAnswerIds[index] ?? `${index + 1}`] = null;
      }
      result[question.id ?? ""] = emptyMap;

      return result;
    }

    if (question.type === QuestionType.FILL_IN_THE_BLANKS_DND) {
      const blankAnswerIds = getBlankAnswerIds(question.description);
      const maxAnswersAmount = getBlankCount(question.description);
      const emptyMap: Record<string, string | null> = {};
      for (let index = 0; index < maxAnswersAmount; index += 1) {
        emptyMap[blankAnswerIds[index] ?? `${index + 1}`] = null;
      }
      result[question.id ?? ""] = emptyMap;

      return result;
    }

    result[question.id ?? ""] =
      question?.options?.reduce(
        (optionMap, option) => {
          if (option.id) {
            optionMap[option.id] = null;
          }
          return optionMap;
        },
        {} as Record<string, string | null>,
      ) || {};

    return result;
  }, {} as AnswersMap);
}

function prepareEmptyOpenAnswers(questions: Questions): OpenAnswersMap {
  return questions.reduce((result, question) => {
    result[question.id] = "";
    return result;
  }, {} as OpenAnswersMap);
}

function prepareOptionAnswers(questions: Questions): AnswersMap {
  return questions.reduce((result, question) => {
    if (question.type === QuestionType.TRUE_OR_FALSE) {
      result[question.id] =
        question?.options?.reduce(
          (optionMap, option) => {
            optionMap[option.id ?? "0"] = option.studentAnswer ?? "";
            return optionMap;
          },
          {} as Record<string, string | null>,
        ) || {};

      return result;
    }

    if (question.type === QuestionType.FILL_IN_THE_BLANKS_TEXT) {
      const blankAnswerIds = getBlankAnswerIds(question.description);
      const maxAnswersAmount = getBlankCount(question.description, question?.options?.length ?? 0);
      const questionMap: Record<string, string | null> = {};
      for (let index = 0; index < maxAnswersAmount; index += 1) {
        const blankAnswerId = blankAnswerIds[index];
        const option = blankAnswerId
          ? question?.options?.find(({ id }) => id === blankAnswerId)
          : question?.options?.[index];
        questionMap[blankAnswerId ?? `${index + 1}`] = option?.studentAnswer ?? "";
      }
      result[question.id ?? ""] = questionMap;

      return result;
    }

    if (question.type === QuestionType.FILL_IN_THE_BLANKS_DND) {
      const blankAnswerIds = getBlankAnswerIds(question.description);
      const maxAnswersAmount = getBlankCount(question.description);
      const questionMap: Record<string, string | null> = {};
      for (let index = 0; index < maxAnswersAmount; index += 1) {
        const blankAnswerId = blankAnswerIds[index];
        const option = blankAnswerId
          ? question?.options?.find(({ id }) => id === blankAnswerId)
          : question?.options?.[index];
        questionMap[blankAnswerId ?? `${index + 1}`] = option?.isStudentAnswer
          ? `${option.id}`
          : "";
      }

      result[question.id ?? ""] = questionMap;

      return result;
    }

    result[question.id ?? ""] =
      question?.options?.reduce(
        (optionMap, option) => {
          optionMap[option.id ?? "0"] = option.isStudentAnswer ? `${option.id}` : "";
          return optionMap;
        },
        {} as Record<string, string | null>,
      ) || {};

    return result;
  }, {} as AnswersMap);
}

function prepareMatchingAnswers(questions: Questions): AnswersMap {
  return Object.fromEntries(
    questions.map((question) => [
      question.id,
      Object.fromEntries(
        (question.options ?? []).map((option) => [option.id, option.studentAnswer ?? null]),
      ),
    ]),
  );
}

function prepareOpenAnswers(questions: Questions): OpenAnswersMap {
  return questions.reduce((result, question) => {
    const studentAnswer = question.options?.[0]?.studentAnswer || "";
    const isStudentAnswer = question.options?.[0]?.isStudentAnswer || false;

    result[question.id] = isStudentAnswer ? studentAnswer : "";
    return result;
  }, {} as OpenAnswersMap);
}

export const parseQuizFormData = (input: QuizForm) => {
  const result: EvaluationQuizBody["questionsAnswers"] = [];

  const processSingleAnswerQuestions = (
    questionMap: Record<string, Record<string, string | null>>,
  ) => {
    for (const questionId in questionMap) {
      const answers = questionMap[questionId];
      const answerArray = Object.entries(answers)
        .filter(([_, value]) => value)
        .map(([answerId]) => ({ answerId }));

      if (answerArray.length > 0) {
        result.push({
          questionId,
          answers: answerArray,
        });
      }
    }
  };

  const processFillInTheBlanks = (
    questionMap: Record<string, Record<string, string | null>>,
    { keepBlankPositions }: { keepBlankPositions: boolean },
  ) => {
    for (const questionId in questionMap) {
      const answers = questionMap[questionId];
      const isFilled = (value: string | null): value is string =>
        typeof value === "string" && value.trim() !== "";
      const entries = Object.entries(answers);
      const lastFilledIndex = entries.reduce(
        (last, [, value], index) => (isFilled(value) ? index : last),
        -1,
      );
      const answerArray = entries.flatMap(([answerId, value], index) => {
        const isPositional = /^\d+$/.test(answerId);
        if (isFilled(value)) return [isPositional ? { value } : { answerId, value }];
        // blanks without ids are graded by position, so an empty one before a filled one keeps its slot
        if (keepBlankPositions && isPositional && index < lastFilledIndex) return [{ value: "" }];
        return [];
      });

      if (answerArray.length > 0) {
        result.push({
          questionId,
          answers: answerArray,
        });
      }
    }
  };

  // The API requires every matching question, even an untranslated one with nothing to place.
  const processMatchingQuestions = (questionMap: Record<string, Record<string, string | null>>) => {
    for (const questionId in questionMap) {
      const answers = Object.entries(questionMap[questionId])
        .filter((entry): entry is [string, string] => Boolean(entry[1]))
        .map(([answerId, value]) => ({ answerId, value }));

      result.push({ questionId, answers });
    }
  };

  const processBooleanQuestions = (questionMap: Record<string, Record<string, string | null>>) => {
    for (const questionId in questionMap) {
      const answers = questionMap[questionId];
      const answerArray = Object.entries(answers)
        .filter(([_, value]) => value === "true" || value === "false")
        .map(([answerId, value]) => ({ answerId, value }));

      if (answerArray.length > 0) {
        result.push({
          questionId,
          answers: answerArray,
        });
      }
    }
  };

  const processSimpleResponses = (questionMap: Record<string, string>) => {
    for (const questionId in questionMap) {
      // timed quizzes can be submitted partially; an empty response is an unanswered question
      if (!questionMap[questionId]) continue;

      result.push({
        questionId,
        answers: [
          {
            answerId: questionId,
            value: questionMap[questionId],
          },
        ],
      });
    }
  };

  processSimpleResponses(input.detailedResponses);
  processSimpleResponses(input.briefResponses);
  processSingleAnswerQuestions(input.singleAnswerQuestions);
  processSingleAnswerQuestions(input.photoQuestionSingleChoice);
  processSingleAnswerQuestions(input.multiAnswerQuestions);
  processFillInTheBlanks(input.fillInTheBlanksText, { keepBlankPositions: true });
  // shortcut: an empty drag-and-drop value is rejected by the API, so legacy id-less dnd blanks
  // still shift when filled partially; upgrade if such quizzes get timed
  processFillInTheBlanks(input.fillInTheBlanksDnd, { keepBlankPositions: false });
  processMatchingQuestions(input.matchingQuestions);
  processSingleAnswerQuestions(input.photoQuestionMultipleChoice);
  processBooleanQuestions(input.trueOrFalseQuestions);

  return result;
};

type OpenAnswerField = "briefResponses" | "detailedResponses";
type OptionAnswerField = Exclude<keyof QuizForm, OpenAnswerField>;
type QuizQuestionType = Questions[number]["type"];

const OPEN_ANSWER_FIELDS: Partial<Record<QuizQuestionType, OpenAnswerField>> = {
  brief_response: "briefResponses",
  detailed_response: "detailedResponses",
};

const OPTION_ANSWER_FIELDS: Partial<Record<QuizQuestionType, OptionAnswerField>> = {
  single_choice: "singleAnswerQuestions",
  multiple_choice: "multiAnswerQuestions",
  true_or_false: "trueOrFalseQuestions",
  photo_question_single_choice: "photoQuestionSingleChoice",
  photo_question_multiple_choice: "photoQuestionMultipleChoice",
  fill_in_the_blanks_text: "fillInTheBlanksText",
  fill_in_the_blanks_dnd: "fillInTheBlanksDnd",
  matching: "matchingQuestions",
  scale_1_5: "scaleQuestions",
};

/** Inverse of `parseQuizFormData`: restores autosaved timed-quiz answers into the quiz form. */
export const getDraftQuizAnswers = (
  questions: Questions,
  draftAnswers: EvaluationQuizBody["questionsAnswers"],
): QuizForm => {
  const form = getEmptyQuizAnswers(questions);

  draftAnswers.forEach(({ questionId, answers }) => {
    const questionType = questions.find(({ id }) => id === questionId)?.type;
    if (!questionType) return;

    const openAnswerField = OPEN_ANSWER_FIELDS[questionType];
    const optionAnswerField = OPTION_ANSWER_FIELDS[questionType];

    if (openAnswerField) {
      const [answer] = answers;
      form[openAnswerField][questionId] = answer && "value" in answer ? answer.value : "";
      return;
    }

    if (!optionAnswerField) return;

    const questionMap = { ...form[optionAnswerField][questionId] };
    answers.forEach((answer, index) => {
      // blanks without ids are sent positionally (see parseQuizFormData), keyed "1", "2", ...
      const key = "answerId" in answer ? answer.answerId : `${index + 1}`;
      questionMap[key] = "value" in answer ? answer.value : answer.answerId;
    });
    form[optionAnswerField][questionId] = questionMap;
  });

  return form;
};

export function getCurrentChapterId(
  course: GetCourseResponse["data"],
  lessonId: string,
): string | undefined {
  return (
    course.chapters.find((chapter) => chapter.lessons.some((lesson) => lesson.id === lessonId))
      ?.id ?? course.chapters[0]?.id
  );
}

export const findFirstNotStartedLessonId = (course: GetCourseResponse["data"]) => {
  const allLessons = flatMap(course.chapters, (chapter) => chapter.lessons);
  return find(allLessons, (lesson) => lesson.status === LESSON_PROGRESS_STATUSES.NOT_STARTED)?.id;
};

// A failed quiz can still be retaken, so it resumes like an in-progress lesson.
export const isResumableLessonStatus = (status: string) =>
  status === LESSON_PROGRESS_STATUSES.IN_PROGRESS || status === LESSON_PROGRESS_STATUSES.FAILED;

export const findFirstInProgressLessonId = (course: GetCourseResponse["data"]) => {
  const allLessons = flatMap(course.chapters, (chapter) => chapter.lessons);

  return find(allLessons, (lesson) => isResumableLessonStatus(lesson.status))?.id;
};

export const findFirstLessonId = (course: GetCourseResponse["data"]) => {
  const allLessons = flatMap(course.chapters, (chapter) => chapter.lessons);

  return find(allLessons, (lesson) => Boolean(lesson?.id))?.id;
};

export const findFirstLessonIdForCompletedCourse = (course: GetCourseResponse["data"]) => {
  const allLessons = flatMap(course.chapters, (chapter) => chapter.lessons);

  const isCompletedCourse =
    allLessons.length > 0 &&
    allLessons.every((lesson) => lesson.status === LESSON_PROGRESS_STATUSES.COMPLETED);

  return isCompletedCourse ? allLessons[0]?.id : undefined;
};

export const isNextBlocked = (
  currentLessonIndex: number,
  totalLessons: number,
  isNextChapterFreemium: boolean,
  isEnrolled: boolean,
  cannotEnterNextLesson: boolean,
) => {
  const isLastLessonInChapter = currentLessonIndex === totalLessons - 1;
  const isNextChapterPaid = !isNextChapterFreemium;
  const isUserNotEnrolled = !isEnrolled;
  const isNextChapterAvailable = isLastLessonInChapter && isNextChapterPaid && isUserNotEnrolled;

  return isNextChapterAvailable || cannotEnterNextLesson;
};

export const isPreviousBlocked = (
  currentLessonIndex: number,
  isPrevChapterFreemium: boolean,
  isEnrolled: boolean,
) => {
  const isFirstLessonInChapter = currentLessonIndex === 0;
  const isPrevChapterPaid = !isPrevChapterFreemium;
  const isUserNotEnrolled = !isEnrolled;

  return isFirstLessonInChapter && isPrevChapterPaid && isUserNotEnrolled;
};

export const leftAttemptsToDisplay = (
  attempts: number | null,
  attemptsLimit: number | null,
  canRetake: boolean,
  cooldownTimeLeft: number | null,
): string => {
  if (attemptsLimit === null) return "";

  const leftAttempts = attemptsLimit - ((attempts ?? 1) % attemptsLimit);

  if (!canRetake && cooldownTimeLeft !== null) return "(0)";
  if (attemptsLimit === 1) return "(0)";
  if (leftAttempts > 0) return `(${leftAttempts})`;
  return `(${attemptsLimit})`;
};

export const getQuizTooltipText = (
  isUserSubmittedAnswer: boolean,
  canRetake: boolean,
  hoursLeft: number | null,
  quizCooldownInHours: number | null,
): string => {
  if (isUserSubmittedAnswer && !canRetake && hoursLeft !== null) {
    return t("studentLessonView.tooltip.retakeAvailableIn", { time: hoursLeft });
  }

  if (quizCooldownInHours !== null && quizCooldownInHours !== 0) {
    return t("studentLessonView.tooltip.cooldown", { time: quizCooldownInHours });
  }

  return t("studentLessonView.tooltip.noCooldown");
};

export const findFirstNonCompletedLessonId = (course: GetCourseResponse["data"]) => {
  const allLessons = flatMap(course.chapters, (chapter) => chapter.lessons);

  return find(
    allLessons,
    (lesson) =>
      lesson.status === LESSON_PROGRESS_STATUSES.NOT_STARTED ||
      isResumableLessonStatus(lesson.status),
  )?.id;
};

/**
 * Maps a lesson or chapter progress status to the four outline states of the lesson sidebar.
 * Awaiting review reads as in progress and a failed quiz as still to do; the exact status stays
 * available as screen reader text next to the icon.
 */
export const getLessonOutlineState = (status: ProgressStatus): LessonOutlineState =>
  match(status)
    .with(LESSON_PROGRESS_STATUSES.COMPLETED, () => LESSON_OUTLINE_STATES.DONE)
    .with(
      LESSON_PROGRESS_STATUSES.IN_PROGRESS,
      LESSON_PROGRESS_STATUSES.AWAITING_REVIEW,
      () => LESSON_OUTLINE_STATES.CURRENT,
    )
    .with(LESSON_PROGRESS_STATUSES.BLOCKED, () => LESSON_OUTLINE_STATES.LOCKED)
    .with(
      LESSON_PROGRESS_STATUSES.NOT_STARTED,
      LESSON_PROGRESS_STATUSES.FAILED,
      () => LESSON_OUTLINE_STATES.TODO,
    )
    .exhaustive();

type CourseChapters = GetCourseResponse["data"]["chapters"];
type CourseChapterLesson = CourseChapters[number]["lessons"][number];

export type LessonPosition = {
  chapterNumber: number;
  lessonNumber: number;
  lessonTotal: number;
  lesson: CourseChapterLesson;
};

// Where a lesson sits in the course: its chapter number and its place in that chapter.
export const getLessonPosition = (
  chapters: CourseChapters,
  lessonId: string,
): LessonPosition | null => {
  const chapterIndex = chapters.findIndex((chapter) =>
    chapter.lessons.some(({ id }) => id === lessonId),
  );
  if (chapterIndex === -1) return null;

  const chapter = chapters[chapterIndex];
  const lessonIndex = chapter.lessons.findIndex(({ id }) => id === lessonId);
  return {
    chapterNumber: chapter.displayOrder ?? chapterIndex + 1,
    lessonNumber: lessonIndex + 1,
    lessonTotal: chapter.lessons.length,
    lesson: chapter.lessons[lessonIndex],
  };
};
