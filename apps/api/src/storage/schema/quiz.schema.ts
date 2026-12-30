import {
  ASSESSMENT_ATTEMPT_GRADING_STATUSES,
  ASSESSMENT_ATTEMPT_LIMIT_MODES,
  ASSESSMENT_ATTEMPT_RESULTS,
  ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES,
  ASSESSMENT_FEEDBACK_MODES,
  ASSESSMENT_ORDER_MODES,
  ASSESSMENT_SCORING_MODES,
  ASSESSMENT_TEXT_COMPARISON_MODES,
  QUIZ_REVIEW_GRADING_METHODS,
  type AssessmentAnswerGradingStatus,
  type AssessmentAttemptGradingStatus,
  type AssessmentAttemptLimitMode,
  type AssessmentAttemptResult,
  type AssessmentAttemptSubmissionStatus,
  type AssessmentFeedbackMode,
  type AssessmentOrderMode,
  type AssessmentTextComparisonMode,
  type AssessmentGradingMode,
  type AssessmentQuestionType,
  type AssessmentScoringMode,
  type SupportedLanguages,
  type LocalizedText,
  type QuizReviewGradingMethod,
} from "@repo/shared";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  interval,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import {
  availableLocales,
  baseLanguage,
  id,
  tenantId,
  timestampWithTimezone,
  timestamps,
  withTenantIdIndex,
} from "./utils";

import { courseLearningStates, lessons, users } from ".";

export type AssessmentAttemptDraftAnswers = Array<{
  questionId: string;
  answers: Array<{ answerId: string } | { value: string } | { answerId: string; value: string }>;
}>;

export const assessments = pgTable(
  "assessments",
  {
    ...id,
    lessonId: uuid("lesson_id")
      .references(() => lessons.id, { onDelete: "cascade" })
      .notNull(),
    passingScorePercentage: numeric("passing_score_percentage", {
      precision: 5,
      scale: 2,
    }).notNull(),
    attemptLimitMode: text("attempt_limit_mode")
      .$type<AssessmentAttemptLimitMode>()
      .notNull()
      .default(ASSESSMENT_ATTEMPT_LIMIT_MODES.NONE),
    maximumAttempts: integer("maximum_attempts"),
    attemptCooldown: interval("attempt_cooldown"),
    timeLimitMinutes: integer("time_limit_minutes"),
    feedbackMode: text("feedback_mode")
      .$type<AssessmentFeedbackMode>()
      .notNull()
      .default(ASSESSMENT_FEEDBACK_MODES.FULL),
    questionOrderMode: text("question_order_mode")
      .$type<AssessmentOrderMode>()
      .notNull()
      .default(ASSESSMENT_ORDER_MODES.AUTHOR_ORDER),
    answerOptionOrderMode: text("answer_option_order_mode")
      .$type<AssessmentOrderMode>()
      .notNull()
      .default(ASSESSMENT_ORDER_MODES.AUTHOR_ORDER),
    baseLanguage,
    availableLocales,
    ...timestamps,
    tenantId,
  },
  withTenantIdIndex("assessments", (table) => ({
    lessonIdx: index("assessments_tenant_id_lesson_id_idx").on(table.tenantId, table.lessonId),
    lessonUniqueIdx: uniqueIndex("assessments_tenant_id_lesson_id_unique_idx").on(
      table.tenantId,
      table.lessonId,
    ),
    idTenantUniqueIdx: uniqueIndex("assessments_tenant_id_id_unique_idx").on(
      table.tenantId,
      table.id,
    ),
    timeLimitMinutesCheck: check(
      "assessments_time_limit_minutes_check",
      sql`${table.timeLimitMinutes} IS NULL OR ${table.timeLimitMinutes} >= 1`,
    ),
  })),
);

export const assessmentQuestions = pgTable(
  "assessment_questions",
  {
    ...id,
    lineageId: uuid("lineage_id").notNull().defaultRandom(),
    assessmentId: uuid("assessment_id")
      .references(() => assessments.id, { onDelete: "cascade" })
      .notNull(),
    questionType: text("question_type").$type<AssessmentQuestionType>().notNull(),
    displayOrder: integer("display_order").notNull(),
    maximumPoints: numeric("maximum_points", { precision: 8, scale: 2 }).notNull().default("1"),
    gradingMode: text("grading_mode").$type<AssessmentGradingMode>().notNull(),
    scoringMode: text("scoring_mode")
      .$type<AssessmentScoringMode>()
      .notNull()
      .default(ASSESSMENT_SCORING_MODES.ALL_OR_NOTHING),
    prompt: jsonb("prompt").$type<LocalizedText>().notNull().default({}),
    title: jsonb("title").$type<LocalizedText>(),
    description: jsonb("description").$type<LocalizedText>(),
    correctFeedback: jsonb("correct_feedback").$type<LocalizedText>(),
    incorrectFeedback: jsonb("incorrect_feedback").$type<LocalizedText>(),
    ...timestamps,
    tenantId,
  },
  withTenantIdIndex("assessment_questions", (table) => ({
    lineageIdx: index("assessment_questions_tenant_id_lineage_id_idx").on(
      table.tenantId,
      table.lineageId,
    ),
    assessmentDisplayOrderUniqueIdx: uniqueIndex(
      "assessment_questions_tenant_assessment_display_order_idx",
    ).on(table.tenantId, table.assessmentId, table.displayOrder),
    assessmentDisplayOrderIdx: index(
      "assessment_questions_tenant_assessment_display_order_lookup_idx",
    ).on(table.tenantId, table.assessmentId, table.displayOrder),
  })),
);

export const assessmentQuestionChoiceOptions = pgTable(
  "assessment_question_choice_options",
  {
    ...id,
    questionId: uuid("question_id")
      .references(() => assessmentQuestions.id, { onDelete: "cascade" })
      .notNull(),
    language: text("language").$type<SupportedLanguages>().notNull(),
    displayOrder: integer("display_order").notNull(),
    isCorrect: boolean("is_correct").notNull(),
    label: text("label").notNull(),
    feedback: text("feedback"),
    ...timestamps,
    tenantId,
  },
  withTenantIdIndex("assessment_question_choice_options", (table) => ({
    questionLanguageDisplayOrderUniqueIdx: uniqueIndex(
      "assessment_question_choice_options_tenant_question_language_display_order_idx",
    ).on(table.tenantId, table.questionId, table.language, table.displayOrder),
    questionLanguageDisplayOrderIdx: index(
      "assessment_question_choice_options_tenant_question_language_display_order_lookup_idx",
    ).on(table.tenantId, table.questionId, table.language, table.displayOrder),
  })),
);

export const assessmentQuestionTrueFalseStatements = pgTable(
  "assessment_question_true_false_statements",
  {
    ...id,
    questionId: uuid("question_id")
      .references(() => assessmentQuestions.id, { onDelete: "cascade" })
      .notNull(),
    language: text("language").$type<SupportedLanguages>().notNull(),
    displayOrder: integer("display_order").notNull(),
    correctValue: boolean("correct_value").notNull(),
    statement: text("statement").notNull(),
    feedback: text("feedback"),
    ...timestamps,
    tenantId,
  },
  withTenantIdIndex("assessment_question_true_false_statements", (table) => ({
    questionLanguageDisplayOrderUniqueIdx: uniqueIndex(
      "assessment_question_true_false_statements_tenant_question_language_display_order_idx",
    ).on(table.tenantId, table.questionId, table.language, table.displayOrder),
    questionLanguageDisplayOrderIdx: index(
      "assessment_question_true_false_statements_tenant_question_language_display_order_lookup_idx",
    ).on(table.tenantId, table.questionId, table.language, table.displayOrder),
  })),
);

export const assessmentQuestionMatchingPairs = pgTable(
  "assessment_question_matching_pairs",
  {
    ...id,
    questionId: uuid("question_id")
      .references(() => assessmentQuestions.id, { onDelete: "cascade" })
      .notNull(),
    language: text("language").$type<SupportedLanguages>().notNull(),
    displayOrder: integer("display_order").notNull(),
    prompt: text("prompt").notNull(),
    match: text("match").notNull(),
    feedback: text("feedback"),
    ...timestamps,
    tenantId,
  },
  withTenantIdIndex("assessment_question_matching_pairs", (table) => ({
    questionLanguageDisplayOrderUniqueIdx: uniqueIndex(
      "assessment_question_matching_pairs_tenant_question_language_display_order_idx",
    ).on(table.tenantId, table.questionId, table.language, table.displayOrder),
  })),
);

export const assessmentQuestionScaleOptions = pgTable(
  "assessment_question_scale_options",
  {
    ...id,
    questionId: uuid("question_id")
      .references(() => assessmentQuestions.id, { onDelete: "cascade" })
      .notNull(),
    scaleValue: smallint("scale_value").notNull(),
    displayOrder: integer("display_order").notNull(),
    label: jsonb("label").$type<LocalizedText>().notNull().default({}),
    ...timestamps,
    tenantId,
  },
  withTenantIdIndex("assessment_question_scale_options", (table) => ({
    questionScaleValueUniqueIdx: uniqueIndex(
      "assessment_question_scale_options_tenant_question_value_idx",
    ).on(table.tenantId, table.questionId, table.scaleValue),
    questionDisplayOrderUniqueIdx: uniqueIndex(
      "assessment_question_scale_options_tenant_question_display_order_idx",
    ).on(table.tenantId, table.questionId, table.displayOrder),
    questionDisplayOrderIdx: index(
      "assessment_question_scale_options_tenant_question_display_order_lookup_idx",
    ).on(table.tenantId, table.questionId, table.displayOrder),
  })),
);

export const assessmentFeedbackRanges = pgTable(
  "assessment_feedback_ranges",
  {
    ...id,
    assessmentId: uuid("assessment_id")
      .references(() => assessments.id, { onDelete: "cascade" })
      .notNull(),
    minPercent: integer("min_percent").notNull(),
    maxPercent: integer("max_percent").notNull(),
    displayOrder: integer("display_order").notNull(),
    message: jsonb("message").$type<LocalizedText>().notNull().default({}),
    ...timestamps,
    tenantId,
  },
  withTenantIdIndex("assessment_feedback_ranges", (table) => ({
    assessmentDisplayOrderUniqueIdx: uniqueIndex(
      "assessment_feedback_ranges_tenant_assessment_display_order_idx",
    ).on(table.tenantId, table.assessmentId, table.displayOrder),
  })),
);

export const assessmentQuestionOpenTextSettings = pgTable(
  "assessment_question_open_text_settings",
  {
    questionId: uuid("question_id")
      .references(() => assessmentQuestions.id, { onDelete: "cascade" })
      .primaryKey(),
    minimumCharacters: integer("minimum_characters"),
    maximumCharacters: integer("maximum_characters"),
    reviewerInstructions: text("reviewer_instructions"),
    ...timestamps,
    tenantId,
  },
  withTenantIdIndex("assessment_question_open_text_settings"),
);

export const assessmentQuestionBlanks = pgTable(
  "assessment_question_blanks",
  {
    ...id,
    questionId: uuid("question_id")
      .references(() => assessmentQuestions.id, { onDelete: "cascade" })
      .notNull(),
    textComparisonMode: text("text_comparison_mode")
      .$type<AssessmentTextComparisonMode>()
      .notNull()
      .default(ASSESSMENT_TEXT_COMPARISON_MODES.EXACT),
    ...timestamps,
    tenantId,
  },
  withTenantIdIndex("assessment_question_blanks", (table) => ({
    questionIdx: index("assessment_question_blanks_tenant_question_idx").on(
      table.tenantId,
      table.questionId,
    ),
  })),
);

export const assessmentQuestionBlankAnswerSets = pgTable(
  "assessment_question_blank_answer_sets",
  {
    blankId: uuid("blank_id")
      .references(() => assessmentQuestionBlanks.id, { onDelete: "cascade" })
      .notNull(),
    language: text("language").$type<SupportedLanguages>().notNull(),
    preferredAnswer: text("preferred_answer").notNull(),
    acceptedAnswers: text("accepted_answers").array().notNull(),
    ...timestamps,
    tenantId,
  },
  (table) => ({
    ...withTenantIdIndex("assessment_question_blank_answer_sets")(table),
    primaryKey: primaryKey({ columns: [table.tenantId, table.blankId, table.language] }),
    languageBlankIdx: index(
      "assessment_question_blank_answer_sets_tenant_language_target_blank_idx",
    ).on(table.tenantId, table.language, table.blankId),
  }),
);

export const assessmentQuestionDragAndDropOptions = pgTable(
  "assessment_question_drag_and_drop_options",
  {
    ...id,
    questionId: uuid("question_id")
      .references(() => assessmentQuestions.id, { onDelete: "cascade" })
      .notNull(),
    language: text("language").$type<SupportedLanguages>().notNull(),
    label: text("label").notNull(),
    targetBlankId: uuid("target_blank_id").references(() => assessmentQuestionBlanks.id, {
      onDelete: "cascade",
    }),
    displayOrder: integer("display_order").notNull(),
    ...timestamps,
    tenantId,
  },
  withTenantIdIndex("assessment_question_drag_and_drop_options", (table) => ({
    questionLanguageDisplayOrderUniqueIdx: uniqueIndex(
      "assessment_question_drag_and_drop_options_tenant_question_language_display_order_idx",
    ).on(table.tenantId, table.questionId, table.language, table.displayOrder),
    questionLanguageDisplayOrderIdx: index(
      "assessment_question_drag_and_drop_options_tenant_question_language_display_order_lookup_idx",
    ).on(table.tenantId, table.questionId, table.language, table.displayOrder),
    targetBlankIdx: index("assessment_question_drag_and_drop_options_tenant_target_blank_idx")
      .on(table.tenantId, table.targetBlankId)
      .where(sql`${table.targetBlankId} IS NOT NULL`),
  })),
);

export const assessmentAttempts = pgTable(
  "assessment_attempts",
  {
    ...id,
    learningStateId: uuid("learning_state_id").references(() => courseLearningStates.id, {
      onDelete: "cascade",
    }),
    assessmentId: uuid("assessment_id")
      .references(() => assessments.id, { onDelete: "cascade" })
      .notNull(),
    language: text("language").$type<SupportedLanguages>().notNull(),
    learnerId: uuid("learner_id")
      .references(() => users.id)
      .notNull(),
    attemptNumber: integer("attempt_number").notNull(),
    submissionStatus: text("submission_status")
      .$type<AssessmentAttemptSubmissionStatus>()
      .notNull()
      .default(ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES.SUBMITTED),
    gradingStatus: text("grading_status")
      .$type<AssessmentAttemptGradingStatus>()
      .notNull()
      .default(ASSESSMENT_ATTEMPT_GRADING_STATUSES.PENDING),
    result: text("result")
      .$type<AssessmentAttemptResult>()
      .notNull()
      .default(ASSESSMENT_ATTEMPT_RESULTS.PENDING),
    availablePoints: numeric("available_points", { precision: 10, scale: 2 }).notNull(),
    awardedPoints: numeric("awarded_points", { precision: 10, scale: 2 }),
    scorePercentage: numeric("score_percentage", { precision: 5, scale: 2 }),
    hasQuestionLevelAnswers: boolean("has_question_level_answers").notNull().default(true),
    startedAt: timestampWithTimezone({ name: "started_at" })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    submittedAt: timestampWithTimezone({ name: "submitted_at" }),
    gradedAt: timestampWithTimezone({ name: "graded_at" }),
    expiresAt: timestampWithTimezone({ name: "expires_at" }),
    draftAnswers: jsonb("draft_answers").$type<AssessmentAttemptDraftAnswers>(),
    draftSavedAt: timestampWithTimezone({ name: "draft_saved_at" }),
    tenantId,
  },
  (table) => ({
    ...withTenantIdIndex("assessment_attempts")(table),
    attemptUniqueIdx: unique("assessment_attempts_tenant_assessment_learner_number_idx")
      .on(
        table.tenantId,
        table.assessmentId,
        table.learnerId,
        table.attemptNumber,
        table.learningStateId,
      )
      .nullsNotDistinct(),
    learnerAssessmentStartedIdx: index(
      "assessment_attempts_tenant_learner_assessment_started_idx",
    ).on(table.tenantId, table.learnerId, table.assessmentId, table.startedAt),
    reportLatestGradedIdx: index("assessment_attempts_report_latest_graded_idx")
      .on(table.tenantId, table.learnerId, table.assessmentId, table.attemptNumber)
      .where(sql`${table.scorePercentage} IS NOT NULL AND ${table.gradedAt} IS NOT NULL`),
    assessmentLanguageIdx: index("assessment_attempts_tenant_assessment_language_idx").on(
      table.tenantId,
      table.assessmentId,
      table.language,
    ),
    gradingQueueIdx: index("assessment_attempts_tenant_grading_submitted_idx").on(
      table.tenantId,
      table.gradingStatus,
      table.submittedAt,
    ),
    submittedAtCheck: check(
      "assessment_attempts_submitted_at_check",
      sql`${table.submissionStatus} <> 'submitted' OR ${table.submittedAt} IS NOT NULL`,
    ),
    inProgressExpiresCheck: check(
      "assessment_attempts_in_progress_expires_check",
      sql`${table.submissionStatus} <> 'in_progress' OR ${table.expiresAt} IS NOT NULL`,
    ),
  }),
);

export const assessmentAttemptQuestionAnswers = pgTable(
  "assessment_attempt_question_answers",
  {
    ...id,
    attemptId: uuid("attempt_id")
      .references(() => assessmentAttempts.id, { onDelete: "cascade" })
      .notNull(),
    questionId: uuid("question_id")
      .references(() => assessmentQuestions.id, { onDelete: "cascade" })
      .notNull(),
    gradingStatus: text("grading_status").$type<AssessmentAnswerGradingStatus>().notNull(),
    awardedPoints: numeric("awarded_points", { precision: 8, scale: 2 }),
    submittedAt: timestampWithTimezone({ name: "submitted_at" }).notNull(),
    tenantId,
  },
  (table) => ({
    ...withTenantIdIndex("assessment_attempt_question_answers")(table),
    attemptQuestionUniqueIdx: uniqueIndex(
      "assessment_attempt_question_answers_tenant_attempt_question_idx",
    ).on(table.tenantId, table.attemptId, table.questionId),
    attemptIdx: index("assessment_attempt_question_answers_tenant_attempt_idx").on(
      table.tenantId,
      table.attemptId,
    ),
    gradingQueueIdx: index("assessment_attempt_question_answers_tenant_grading_submitted_idx").on(
      table.tenantId,
      table.gradingStatus,
      table.submittedAt,
    ),
  }),
);

export const assessmentAttemptChoiceSelections = pgTable(
  "assessment_attempt_choice_selections",
  {
    questionAnswerId: uuid("question_answer_id")
      .references(() => assessmentAttemptQuestionAnswers.id, { onDelete: "cascade" })
      .notNull(),
    selectedOptionId: uuid("selected_option_id")
      .references(() => assessmentQuestionChoiceOptions.id, { onDelete: "cascade" })
      .notNull(),
    tenantId,
  },
  (table) => ({
    ...withTenantIdIndex("assessment_attempt_choice_selections")(table),
    primaryKey: primaryKey({
      columns: [table.tenantId, table.questionAnswerId, table.selectedOptionId],
    }),
    selectedOptionIdx: index("assessment_attempt_choice_selections_tenant_option_idx").on(
      table.tenantId,
      table.selectedOptionId,
    ),
  }),
);

export const assessmentAttemptStatementAnswers = pgTable(
  "assessment_attempt_statement_answers",
  {
    questionAnswerId: uuid("question_answer_id")
      .references(() => assessmentAttemptQuestionAnswers.id, { onDelete: "cascade" })
      .notNull(),
    statementId: uuid("statement_id")
      .references(() => assessmentQuestionTrueFalseStatements.id, { onDelete: "cascade" })
      .notNull(),
    submittedValue: boolean("submitted_value").notNull(),
    tenantId,
  },
  (table) => ({
    ...withTenantIdIndex("assessment_attempt_statement_answers")(table),
    primaryKey: primaryKey({
      columns: [table.tenantId, table.questionAnswerId, table.statementId],
    }),
    statementIdx: index("assessment_attempt_statement_answers_tenant_statement_idx").on(
      table.tenantId,
      table.statementId,
    ),
  }),
);

export const assessmentAttemptBlankAnswers = pgTable(
  "assessment_attempt_blank_answers",
  {
    questionAnswerId: uuid("question_answer_id")
      .references(() => assessmentAttemptQuestionAnswers.id, { onDelete: "cascade" })
      .notNull(),
    blankId: uuid("blank_id")
      .references(() => assessmentQuestionBlanks.id, { onDelete: "cascade" })
      .notNull(),
    submittedText: text("submitted_text"),
    selectedDragOptionId: uuid("selected_drag_option_id").references(
      () => assessmentQuestionDragAndDropOptions.id,
      {
        onDelete: "cascade",
      },
    ),
    tenantId,
  },
  (table) => ({
    ...withTenantIdIndex("assessment_attempt_blank_answers")(table),
    primaryKey: primaryKey({
      columns: [table.tenantId, table.questionAnswerId, table.blankId],
    }),
    selectedOptionIdx: index("assessment_attempt_blank_answers_tenant_selected_option_idx").on(
      table.tenantId,
      table.selectedDragOptionId,
    ),
  }),
);

export const assessmentAttemptMatchingAnswers = pgTable(
  "assessment_attempt_matching_answers",
  {
    questionAnswerId: uuid("question_answer_id")
      .references(() => assessmentAttemptQuestionAnswers.id, { onDelete: "cascade" })
      .notNull(),
    pairId: uuid("pair_id")
      .references(() => assessmentQuestionMatchingPairs.id, { onDelete: "cascade" })
      .notNull(),
    submittedMatch: text("submitted_match").notNull(),
    tenantId,
  },
  (table) => ({
    ...withTenantIdIndex("assessment_attempt_matching_answers")(table),
    primaryKey: primaryKey({ columns: [table.tenantId, table.questionAnswerId, table.pairId] }),
    pairIdx: index("assessment_attempt_matching_answers_tenant_pair_idx").on(
      table.tenantId,
      table.pairId,
    ),
  }),
);

export const assessmentAttemptOpenTextAnswers = pgTable(
  "assessment_attempt_open_text_answers",
  {
    questionAnswerId: uuid("question_answer_id")
      .references(() => assessmentAttemptQuestionAnswers.id, { onDelete: "cascade" })
      .primaryKey(),
    submittedText: text("submitted_text").notNull(),
    tenantId,
  },
  withTenantIdIndex("assessment_attempt_open_text_answers"),
);

export const assessmentAttemptScaleSelections = pgTable(
  "assessment_attempt_scale_selections",
  {
    questionAnswerId: uuid("question_answer_id")
      .references(() => assessmentAttemptQuestionAnswers.id, { onDelete: "cascade" })
      .primaryKey(),
    selectedScaleOptionId: uuid("selected_scale_option_id")
      .references(() => assessmentQuestionScaleOptions.id, { onDelete: "cascade" })
      .notNull(),
    tenantId,
  },
  withTenantIdIndex("assessment_attempt_scale_selections"),
);

export const assessmentAttemptQuestionAnswerReviews = pgTable(
  "assessment_attempt_question_answer_reviews",
  {
    ...id,
    questionAnswerId: uuid("question_answer_id")
      .references(() => assessmentAttemptQuestionAnswers.id, { onDelete: "cascade" })
      .notNull(),
    revisionNumber: integer("revision_number").notNull(),
    reviewerId: uuid("reviewer_id")
      .references(() => users.id)
      .notNull(),
    gradingMethod: text("grading_method")
      .$type<QuizReviewGradingMethod>()
      .default(QUIZ_REVIEW_GRADING_METHODS.PASS_FAIL)
      .notNull(),
    awardedPoints: numeric("awarded_points", { precision: 8, scale: 2 }).notNull(),
    explanation: text("explanation").notNull(),
    explanationLanguage: text("explanation_language").$type<SupportedLanguages>().notNull(),
    reviewedAt: timestampWithTimezone({ name: "reviewed_at" })
      .default(sql`CURRENT_TIMESTAMP`)
      .notNull(),
    tenantId,
  },
  withTenantIdIndex("assessment_attempt_question_answer_reviews", (table) => ({
    attemptRevisionUniqueIdx: uniqueIndex(
      "assessment_attempt_question_answer_reviews_tenant_attempt_revisionNumber_idx",
    ).on(table.tenantId, table.questionAnswerId, table.revisionNumber),
    attemptRevisionIdx: index(
      "assessment_attempt_question_answer_reviews_tenant_attempt_revisionNumber_lookup_idx",
    ).on(table.tenantId, table.questionAnswerId, table.revisionNumber),
    reviewerCreatedIdx: index(
      "assessment_attempt_question_answer_reviews_tenant_reviewer_created_idx",
    ).on(table.tenantId, table.reviewerId, table.reviewedAt),
  })),
);
