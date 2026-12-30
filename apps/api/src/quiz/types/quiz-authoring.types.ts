import type { QuizAuthoringRepository } from "../repositories/quiz-authoring.repository";
import type {
  AssessmentFeedbackMode,
  AssessmentGradingMode,
  AssessmentOrderMode,
  AssessmentAttemptLimitMode,
  AssessmentQuestionType,
  AssessmentScoringMode,
  AssessmentTextComparisonMode,
  SupportedLanguages,
} from "@repo/shared";
import type { InferSelectModel } from "drizzle-orm";
import type { UUIDType } from "src/common";
import type {
  assessmentFeedbackRanges,
  assessmentQuestionBlanks,
  assessmentQuestionBlankAnswerSets,
  assessmentQuestionChoiceOptions,
  assessmentQuestionDragAndDropOptions,
  assessmentQuestionMatchingPairs,
  assessmentQuestionOpenTextSettings,
  assessmentQuestionScaleOptions,
  assessmentQuestionTrueFalseStatements,
} from "src/storage/schema";

export type QuizAuthoringInput = {
  lessonId?: UUIDType;
  chapterId?: UUIDType;
  title: string;
  description?: string;
  thresholdScore: number;
  attemptsLimit: number | null;
  quizCooldownInHours: number | null;
  /** Undefined keeps the stored value on update; null removes the limit. */
  timeLimitMinutes?: number | null;
  displayOrder?: number;
  language: SupportedLanguages;
  feedbackMode?: AssessmentFeedbackMode;
  /** Undefined keeps the stored value on update. */
  questionOrderMode?: AssessmentOrderMode;
  /** Undefined keeps the stored value on update. */
  answerOptionOrderMode?: AssessmentOrderMode;
  feedbackRanges?: QuizAuthoringFeedbackRange[];
  questions?: QuizAuthoringQuestion[];
};

export type QuizAuthoringFeedbackRange = {
  id?: UUIDType;
  minPercent: number;
  maxPercent: number;
  message: string;
};

export type QuizAuthoringQuestion = {
  id: UUIDType;
  questionType: AssessmentQuestionType;
  displayOrder: number;
  maximumPoints: string;
  gradingMode: AssessmentGradingMode;
  scoringMode: AssessmentScoringMode;
  prompt: string;
  title: string;
  description: string | null;
  /** Shown after grading when the question earned its full points; undefined keeps the stored value. */
  correctFeedback?: string | null;
  /** Shown after grading when the question earned less than its full points; undefined keeps the stored value. */
  incorrectFeedback?: string | null;
  photoS3Key: string | null;
  options: QuizAuthoringOption[];
  trueFalseStatements: QuizAuthoringTrueFalseStatement[];
  scaleOptions: QuizAuthoringScaleOption[];
  openTextSettings: QuizAuthoringOpenTextSettings | null;
  blanks: QuizAuthoringBlank[];
  dragAndDropOptions: QuizAuthoringDragAndDropOption[];
  matchingPairs: QuizAuthoringMatchingPair[];
};

export type QuizAuthoringOption = {
  id: UUIDType;
  displayOrder: number;
  isCorrect: boolean;
  label: string;
  /** Shown after grading when the learner picked this option; undefined keeps the stored value. */
  feedback?: string | null;
};

export type QuizAuthoringTrueFalseStatement = {
  id: UUIDType;
  displayOrder: number;
  correctValue: boolean;
  statement: string;
  feedback?: string | null;
};

export type QuizAuthoringScaleOption = {
  id: UUIDType;
  displayOrder: number;
  scaleValue: number;
  label: string;
};

export type QuizAuthoringOpenTextSettings = {
  minimumCharacters: number | null;
  maximumCharacters: number | null;
  reviewerInstructions: string | null;
};

export type QuizAuthoringBlank = {
  id: UUIDType;
  textComparisonMode: AssessmentTextComparisonMode;
  answerSets: Array<{
    preferredAnswer: string;
    acceptedAnswers: string[];
  }>;
};

export type QuizAuthoringDragAndDropOption = {
  id: UUIDType;
  label: string;
  targetBlankId: UUIDType | null;
  displayOrder: number;
};

export type QuizAuthoringMatchingPair = {
  id: UUIDType;
  displayOrder: number;
  prompt: string;
  match: string;
  feedback?: string | null;
};

export type QuizLessonCreateData = {
  language: SupportedLanguages;
  lesson: {
    chapterId: UUIDType;
    type: string;
    title: string;
    description: string | null;
    thresholdScore: number;
    attemptsLimit: number | null;
    quizCooldownInHours: number | null;
    displayOrder?: number;
  };
  assessment: {
    passingScorePercentage: string;
    attemptLimitMode: AssessmentAttemptLimitMode;
    maximumAttempts: number | null;
    attemptCooldown: string | null;
    timeLimitMinutes: number | null;
    feedbackMode: AssessmentFeedbackMode;
    questionOrderMode: AssessmentOrderMode;
    answerOptionOrderMode: AssessmentOrderMode;
    baseLanguage: SupportedLanguages;
    availableLocales: SupportedLanguages[];
  };
  feedbackRanges: QuizAuthoringFeedbackRange[];
  questions: QuizAuthoringQuestion[];
};

export type QuizLessonUpdateData = {
  lessonId: UUIDType;
  lesson: {
    language: SupportedLanguages;
    title?: string;
    description?: string | null;
    thresholdScore?: number;
    attemptsLimit?: number | null;
    quizCooldownInHours?: number | null;
  };
  assessment: {
    passingScorePercentage?: string;
    attemptLimitMode?: AssessmentAttemptLimitMode;
    maximumAttempts?: number | null;
    attemptCooldown?: string | null;
    timeLimitMinutes?: number | null;
    feedbackMode?: AssessmentFeedbackMode;
    questionOrderMode?: AssessmentOrderMode;
    answerOptionOrderMode?: AssessmentOrderMode;
  };
  feedbackRanges?: QuizAuthoringFeedbackRange[];
  questions?: QuizAuthoringQuestion[];
};

export type QuizAuthoringAssessment = {
  id: UUIDType;
  passingScorePercentage: string;
  attemptLimitMode: AssessmentAttemptLimitMode;
  maximumAttempts: number | null;
  attemptCooldown: string | null;
  timeLimitMinutes: number | null;
  feedbackMode: AssessmentFeedbackMode;
  questionOrderMode: AssessmentOrderMode;
  answerOptionOrderMode: AssessmentOrderMode;
  baseLanguage: SupportedLanguages;
  availableLocales: SupportedLanguages[];
};

export type QuizAuthoringLocalizedQuestion = Omit<
  QuizAuthoringQuestion,
  "prompt" | "title" | "description" | "correctFeedback" | "incorrectFeedback" | "scaleOptions"
> & {
  prompt: string;
  title: string;
  description: string | null;
  correctFeedback: string | null;
  incorrectFeedback: string | null;
  scaleOptions: Array<Omit<QuizAuthoringScaleOption, "label"> & { label: string }>;
};

export type QuizAuthoringLocalizedReadModel = {
  lesson: {
    id: UUIDType;
    chapterId: UUIDType;
    title: string;
    description: string | null;
    displayOrder: number | null;
  };
  assessment: QuizAuthoringAssessment;
  feedbackRanges: QuizAuthoringFeedbackRange[];
  questions: QuizAuthoringLocalizedQuestion[];
};

export type ChoiceOptionRow = InferSelectModel<typeof assessmentQuestionChoiceOptions>;
export type TrueFalseStatementRow = InferSelectModel<typeof assessmentQuestionTrueFalseStatements>;
export type ScaleOptionRow = InferSelectModel<typeof assessmentQuestionScaleOptions>;
export type FeedbackRangeRow = InferSelectModel<typeof assessmentFeedbackRanges>;
export type LocalizedFeedbackRangeRow = Omit<FeedbackRangeRow, "message"> & { message: string };
export type OpenTextSettingsRow = InferSelectModel<typeof assessmentQuestionOpenTextSettings>;
export type BlankRow = InferSelectModel<typeof assessmentQuestionBlanks>;
export type DragAndDropOptionRow = InferSelectModel<typeof assessmentQuestionDragAndDropOptions>;
export type MatchingPairRow = InferSelectModel<typeof assessmentQuestionMatchingPairs>;
export type BlankAnswerSetRow = InferSelectModel<typeof assessmentQuestionBlankAnswerSets>;

export type PromptImageRow = {
  questionId: UUIDType;
  resourceId: UUIDType;
  reference: string;
};

export type QuestionImageResourceRow = {
  id: UUIDType;
  reference: string;
  contentType: string;
  uploadedBy: UUIDType | null;
  archived: boolean;
};

export type LocalizedChoiceOptionRow = Omit<ChoiceOptionRow, "label"> & { label: string };
export type LocalizedTrueFalseStatementRow = Omit<TrueFalseStatementRow, "statement"> & {
  statement: string;
};
export type LocalizedScaleOptionRow = Omit<ScaleOptionRow, "label"> & { label: string };
export type LocalizedDragAndDropOptionRow = Omit<DragAndDropOptionRow, "label"> & { label: string };

export type QuizAuthoringRows = {
  lesson: NonNullable<Awaited<ReturnType<QuizAuthoringRepository["findLesson"]>>>;
  assessment: NonNullable<Awaited<ReturnType<QuizAuthoringRepository["findAssessmentByLessonId"]>>>;
  questions: Awaited<ReturnType<QuizAuthoringRepository["findQuestions"]>>;
  choiceOptions: LocalizedChoiceOptionRow[];
  trueFalseStatements: LocalizedTrueFalseStatementRow[];
  scaleOptions: LocalizedScaleOptionRow[];
  feedbackRanges: LocalizedFeedbackRangeRow[];
  openTextSettings: OpenTextSettingsRow[];
  blanks: BlankRow[];
  answerSets: BlankAnswerSetRow[];
  dragOptions: LocalizedDragAndDropOptionRow[];
  matchingPairs: MatchingPairRow[];
  promptImages: PromptImageRow[];
};
