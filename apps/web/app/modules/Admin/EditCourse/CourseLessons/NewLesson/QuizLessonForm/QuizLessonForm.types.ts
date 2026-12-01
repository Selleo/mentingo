import type { AssessmentScoringMode } from "@repo/shared";

export type QuizFeedbackRange = {
  id?: string;
  minPercent: number;
  maxPercent: number;
  message: string;
};

export enum QuestionIcons {
  MultiSelect = "MultiSelect",
  SingleSelect = "SingleSelect",
  TrueOrFalse = "TrueOrFalse",
  BriefResponse = "BriefResponse",
  DetailedResponse = "DetailedResponse",
  PhotoQuestion = "PhotoQuestion",
  FillInTheBlanks = "FillInTheBlanks",
  GapFill = "GapFill",
  Matching = "Equal",
  Scale_1_5 = "Questionnaire",
}

export type QuestionOption = {
  id?: string;
  sortableId: string;
  optionText: string;
  isCorrect: boolean;
  displayOrder: number;
  matchedWord?: string;
  scaleAnswer?: number;
  feedback?: string;
};

export type Question = {
  id?: string;
  sortableId: string;
  type: QuestionType;
  description?: string;
  photoS3Key?: string;
  photoS3SingedUrl?: string;
  requiresReview?: boolean;
  displayOrder: number;
  title: string;
  options?: QuestionOption[];
  scoringMode?: AssessmentScoringMode;
  correctFeedback?: string;
  incorrectFeedback?: string;
};

export enum QuestionType {
  SINGLE_CHOICE = "single_choice",
  MULTIPLE_CHOICE = "multiple_choice",
  TRUE_OR_FALSE = "true_or_false",
  BRIEF_RESPONSE = "brief_response",
  DETAILED_RESPONSE = "detailed_response",
  PHOTO_QUESTION_SINGLE_CHOICE = "photo_question_single_choice",
  PHOTO_QUESTION_MULTIPLE_CHOICE = "photo_question_multiple_choice",
  FILL_IN_THE_BLANKS_TEXT = "fill_in_the_blanks_text",
  FILL_IN_THE_BLANKS_DND = "fill_in_the_blanks_dnd",
  SCALE_1_5 = "scale_1_5",
  MATCHING = "matching",
}
