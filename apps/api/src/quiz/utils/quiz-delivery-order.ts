import { createHash } from "node:crypto";

import {
  ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES,
  ASSESSMENT_ORDER_MODES,
  type AssessmentAttemptSubmissionStatus,
  type AssessmentOrderMode,
} from "@repo/shared";
import { sortBy } from "lodash";
import { match } from "ts-pattern";

import type {
  QuizAuthoringAssessment,
  QuizAuthoringLocalizedQuestion,
} from "../types/quiz-authoring.types";
import type { QuizAttemptOrderIdentity } from "../types/quiz-runtime.types";
import type { UUIDType } from "src/common";

type QuizOrderSettings = Pick<
  QuizAuthoringAssessment,
  "questionOrderMode" | "answerOptionOrderMode"
>;

export const isQuizOrderRandomized = (settings: QuizOrderSettings) =>
  settings.questionOrderMode === ASSESSMENT_ORDER_MODES.RANDOM ||
  settings.answerOptionOrderMode === ASSESSMENT_ORDER_MODES.RANDOM;

type LatestQuizAttempt = {
  attemptNumber: number;
  submissionStatus: AssessmentAttemptSubmissionStatus;
} | null;

export const selectQuizOrderAttemptNumber = (
  latestAttempt: LatestQuizAttempt,
  reviewedAttemptNumber: number | null,
  nextAttemptNumber = (latestAttempt?.attemptNumber ?? 0) + 1,
) => {
  if (latestAttempt?.submissionStatus === ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES.IN_PROGRESS)
    return latestAttempt.attemptNumber;
  if (reviewedAttemptNumber !== null) return reviewedAttemptNumber;
  return nextAttemptNumber;
};

export const buildQuizAttemptOrderKey = (identity: QuizAttemptOrderIdentity) =>
  [
    identity.assessmentId,
    identity.learnerId,
    identity.learningStateId ?? "none",
    identity.attemptNumber,
  ].join(":");

const sortByOrderKey = <Item extends { id: UUIDType }>(items: Item[], orderKey: string) =>
  sortBy(items, ({ id }) => createHash("sha256").update(`${orderKey}:${id}`).digest("hex"));

const orderQuestions = (
  questions: QuizAuthoringLocalizedQuestion[],
  questionOrderMode: AssessmentOrderMode,
  attemptOrderKey: string,
) =>
  match(questionOrderMode)
    .with(ASSESSMENT_ORDER_MODES.AUTHOR_ORDER, () => questions)
    .with(ASSESSMENT_ORDER_MODES.RANDOM, () =>
      sortByOrderKey(questions, attemptOrderKey).map((question, index) => ({
        ...question,
        displayOrder: index + 1,
      })),
    )
    .exhaustive();

const orderAnswerOptions = (
  question: QuizAuthoringLocalizedQuestion,
  answerOptionOrderMode: AssessmentOrderMode,
  attemptOrderKey: string,
) =>
  match(answerOptionOrderMode)
    .with(ASSESSMENT_ORDER_MODES.AUTHOR_ORDER, () => question)
    .with(ASSESSMENT_ORDER_MODES.RANDOM, () => {
      const questionOrderKey = `${attemptOrderKey}:${question.id}`;

      return {
        ...question,
        options: sortByOrderKey(question.options, questionOrderKey),
        trueFalseStatements: sortByOrderKey(question.trueFalseStatements, questionOrderKey),
      };
    })
    .exhaustive();

export const orderQuizQuestionsForAttempt = (
  questions: QuizAuthoringLocalizedQuestion[],
  settings: QuizOrderSettings,
  attemptOrderKey: string,
) =>
  orderQuestions(questions, settings.questionOrderMode, attemptOrderKey).map((question) =>
    orderAnswerOptions(question, settings.answerOptionOrderMode, attemptOrderKey),
  );
