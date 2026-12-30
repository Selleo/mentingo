import { ASSESSMENT_GRADING_MODES, ASSESSMENT_QUESTION_TYPES, LESSON_TYPES } from "@repo/shared";
import { match } from "ts-pattern";

import { normalizeBlankPromptMarkers } from "./quiz-authoring-mapper.utils";

import type {
  QuizAuthoringLocalizedQuestion,
  QuizAuthoringLocalizedReadModel,
} from "../types/quiz-authoring.types";
import type { AdminQuestionBody, AdminLessonWithContentSchema } from "src/lesson/lesson.schema";

const buildSolutionExplanation = (question: QuizAuthoringLocalizedQuestion) => {
  const correctAnswers = [
    ...question.options.filter((option) => option.isCorrect).map((option) => option.label),
    ...question.trueFalseStatements
      .filter((statement) => statement.correctValue)
      .map((statement) => statement.statement),
    ...question.blanks
      .map((blank) => blank.answerSets[0]?.preferredAnswer)
      .filter((answer): answer is string => Boolean(answer)),
    ...question.matchingPairs.map((pair) => `${pair.prompt} – ${pair.match}`),
  ].filter(Boolean);

  if (!correctAnswers.length) return undefined;

  return correctAnswers.join(", ");
};

const mapTargetQuestionToLegacy = (question: QuizAuthoringLocalizedQuestion): AdminQuestionBody => {
  const solutionExplanation = buildSolutionExplanation(question);
  const description = match(question.questionType)
    .with(
      ASSESSMENT_QUESTION_TYPES.FILL_IN_THE_BLANKS_TEXT,
      ASSESSMENT_QUESTION_TYPES.FILL_IN_THE_BLANKS_DND,
      () =>
        normalizeBlankPromptMarkers(
          question.prompt,
          question.blanks.map(({ id }) => id),
        ),
    )
    .otherwise(() => question.description ?? question.prompt);

  const options: NonNullable<AdminQuestionBody["options"]> = question.options.map((option) => ({
    id: option.id,
    optionText: option.label,
    displayOrder: option.displayOrder,
    isCorrect: option.isCorrect,
    feedback: option.feedback,
    matchedWord: null,
    scaleAnswer: null,
  }));

  if (question.trueFalseStatements.length) {
    options.push(
      ...question.trueFalseStatements.map((statement) => ({
        id: statement.id,
        optionText: statement.statement,
        feedback: statement.feedback,
        displayOrder: statement.displayOrder,
        isCorrect: statement.correctValue,
        matchedWord: null,
        scaleAnswer: null,
      })),
    );
  }

  if (question.scaleOptions.length) {
    options.push(
      ...question.scaleOptions.map((option) => ({
        id: option.id,
        optionText: option.label,
        displayOrder: option.displayOrder,
        isCorrect: false,
        matchedWord: null,
        scaleAnswer: option.scaleValue,
      })),
    );
  }

  if (
    question.questionType === ASSESSMENT_QUESTION_TYPES.FILL_IN_THE_BLANKS_TEXT &&
    question.blanks.length
  ) {
    options.push(
      ...question.blanks.map((blank, index) => {
        const answer = blank.answerSets[0]?.preferredAnswer ?? "";
        return {
          id: blank.id,
          optionText: answer,
          displayOrder: index + 1,
          isCorrect: true,
          matchedWord: answer || null,
          scaleAnswer: null,
        };
      }),
    );
  }

  if (question.dragAndDropOptions.length) {
    options.push(
      ...question.dragAndDropOptions.map((option) => ({
        // The legacy contract uses the blank marker ID as the ID of the
        // correct draggable option. This preserves the blank-to-answer
        // relationship when the admin payload is mapped back to the target
        // model.
        id: option.targetBlankId ?? option.id,
        optionText: option.label,
        displayOrder: option.displayOrder,
        isCorrect: option.targetBlankId !== null,
        matchedWord: null,
        scaleAnswer: null,
      })),
    );
  }

  options.push(
    ...question.matchingPairs.map((pair) => ({
      id: pair.id,
      optionText: pair.prompt,
      displayOrder: pair.displayOrder,
      isCorrect: true,
      matchedWord: pair.match,
      feedback: pair.feedback,
      scaleAnswer: null,
    })),
  );

  return {
    id: question.id,
    type: question.questionType as AdminQuestionBody["type"],
    scoringMode: question.scoringMode,
    title: question.title,
    description,
    correctFeedback: question.correctFeedback,
    incorrectFeedback: question.incorrectFeedback,
    displayOrder: question.displayOrder,
    ...(solutionExplanation ? { solutionExplanation } : {}),
    photoS3Key: question.photoS3Key,
    requiresReview: question.gradingMode === ASSESSMENT_GRADING_MODES.MANUAL,
    options,
  };
};

function parseAttemptCooldown(cooldown: string | null) {
  if (!cooldown) return null;

  const hours = cooldown.match(/([\d.]+)\s+hours?/i);
  if (hours) return Number(hours[1]);

  const days = cooldown.match(/([\d.]+)\s+days?/i);
  return days ? Number(days[1]) * 24 : null;
}

export const mapLocalizedQuizAuthoringReadModelToLegacy = (
  model: QuizAuthoringLocalizedReadModel,
): AdminLessonWithContentSchema => ({
  ...model.lesson,
  type: LESSON_TYPES.QUIZ,
  displayOrder: model.lesson.displayOrder ?? 0,
  description: model.lesson.description ?? "",
  thresholdScore: Number(model.assessment.passingScorePercentage),
  attemptsLimit: model.assessment.maximumAttempts,
  quizCooldownInHours: parseAttemptCooldown(model.assessment.attemptCooldown),
  timeLimitMinutes: model.assessment.timeLimitMinutes,
  feedbackMode: model.assessment.feedbackMode,
  questionOrderMode: model.assessment.questionOrderMode,
  answerOptionOrderMode: model.assessment.answerOptionOrderMode,
  feedbackRanges: model.feedbackRanges,
  questions: model.questions.map(mapTargetQuestionToLegacy),
  aiMentor: null,
});
