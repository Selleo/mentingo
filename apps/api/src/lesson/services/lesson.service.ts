import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES,
  ASSESSMENT_FEEDBACK_MODES,
  ASSESSMENT_TIMED_ATTEMPT_SUBMIT_GRACE_SECONDS,
  COURSE_ENROLLMENT,
  COURSE_STATUSES,
  ENTITY_TYPES,
  PERMISSIONS,
  QUIZ_ATTEMPT_START_STATUSES,
  type PermissionKey,
  type SupportedLanguages,
} from "@repo/shared";
import { and, eq, isNotNull } from "drizzle-orm";
import { isNumber } from "lodash";

import { AiService } from "src/ai/services/ai.service";
import { THREAD_STATUS } from "src/ai/utils/ai.type";
import { DatabasePg } from "src/common";
import { getGroupManagerCourseScopeCondition } from "src/common/permissions/group-manager-scope.utils";
import { hasAnyPermission, hasPermission } from "src/common/permissions/permission.utils";
import { injectResourcesIntoContent } from "src/common/utils/injectResourcesIntoContent";
import {
  canTrackLessonProgress,
  LEARNING_MODE_REQUIRED_ERROR_KEY,
  shouldRequireLearningModeForProgress,
} from "src/common/utils/lessonLearningAccess";
import { courseLearningContext } from "src/course-repetition/course-learning-context";
import { CourseRepetitionService } from "src/course-repetition/course-repetition.service";
import { LessonProgressChangedEvent } from "src/events";
import { RESOURCE_RELATIONSHIP_TYPES } from "src/file/file.constants";
import { FileService } from "src/file/file.service";
import { HostedVideoStatusService } from "src/file/hosted-video-status.service";
import { IMAGE_QUALITY } from "src/file/image-variants/image-variant.constants";
import { FILE_DELIVERY_TYPE } from "src/file/types/file-delivery.type";
import { streamFileToResponse } from "src/file/utils/streamFileToResponse";
import { getVideoProviderFromReference } from "src/file/utils/videoProvider";
import { LessonAudioProgressService } from "src/lesson-audio-progress/lesson-audio-progress.service";
import { LessonVideoProgressService } from "src/lesson-video-progress/lesson-video-progress.service";
import { LiveTrainingService } from "src/live-training/live-training.service";
import { LocalizationService } from "src/localization/localization.service";
import { ENTITY_TYPE } from "src/localization/localization.types";
import { OutboxPublisher } from "src/outbox/outbox.publisher";
import { PermissionsService } from "src/permissions/permissions.service";
import { QUEUE_NAMES, QueueService } from "src/queue";
import {
  getQuizOpenAttemptTiming,
  mapQuizOpenAttemptToState,
} from "src/quiz/mappers/quiz-runtime.mapper";
import { QuizRuntimeService } from "src/quiz/services/quiz-runtime.service";
import { ResourceLibraryService } from "src/resource-library/resource-library.service";
import {
  chapters,
  courses,
  courseStudentMode,
  lessons,
  studentCourses,
  studentLessonProgress,
} from "src/storage/schema";
import { StudentLessonProgressService } from "src/studentLessonProgress/studentLessonProgress.service";
import { isQuizAccessAllowed } from "src/utils/isQuizAccessAllowed";

import {
  createLessonResourceIdRegex,
  extractLessonResourceIds,
} from "../lesson-resource-references";
import { LESSON_TYPES } from "../lesson.type";
import {
  QUIZ_ATTEMPT_EXPIRATION_JOB_NAME,
  QUIZ_ATTEMPT_FINALIZATION_STATUSES,
} from "../repositories/lesson.constants";
import { LessonRepository } from "../repositories/lesson.repository";

import type {
  ExpiredQuizAttemptFinalization,
  LessonQuizSubmissionOptions,
  QuizEvaluationResult,
  QuizSubmissionAccess,
} from "../lesson-quiz-attempt.types";
import type { LessonResourceMetadata, ResourceWithUrlError } from "../lesson-resource.types";
import type {
  AnswerQuestionBody,
  LessonsFilters,
  LessonShow,
  QuestionBody,
  QuestionDetails,
  SaveQuizAttemptDraftBody,
  SaveQuizAttemptDraftResponse,
  StartQuizAttemptBody,
  StartQuizAttemptResponse,
} from "../lesson.schema";
import type {
  AudioResourceLesson,
  EnrolledLessonWithSearch,
} from "../repositories/lesson.repository";
import type { Request, Response } from "express";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { FilePreviewFormat, FilePreviewOptions } from "src/file/types/file-preview.type";
import type { QuizAttemptExpirationJobData } from "src/queue";
import type { QuizOpenAttempt } from "src/quiz/types/quiz-runtime.types";

@Injectable()
export class LessonService {
  private readonly logger = new Logger(LessonService.name);

  constructor(
    @Inject("DB") private readonly db: DatabasePg,
    private readonly lessonRepository: LessonRepository,
    private readonly fileService: FileService,
    private readonly studentLessonProgressService: StudentLessonProgressService,
    private readonly aiService: AiService,
    private readonly outboxPublisher: OutboxPublisher,
    private readonly localizationService: LocalizationService,
    private readonly permissionsService: PermissionsService,
    private readonly liveTrainingService: LiveTrainingService,
    private readonly lessonVideoProgressService: LessonVideoProgressService,
    private readonly lessonAudioProgressService: LessonAudioProgressService,
    private readonly resourceLibraryService: ResourceLibraryService,
    private readonly quizRuntimeService: QuizRuntimeService,
    private readonly hostedVideoStatusService: HostedVideoStatusService,
    private readonly queueService: QueueService,
    private readonly courseRepetitionService: CourseRepetitionService,
  ) {}

  async getLessonById(
    id: UUIDType,
    userId: UUIDType | null | undefined,
    currentUser: CurrentUserType | null,
    language?: SupportedLanguages,
    allowLazyQuizFinalize = true,
  ): Promise<LessonShow> {
    if (!currentUser) {
      return this.getPublicLessonById(id, language);
    }

    let isManagerPreview = false;

    if (hasAnyPermission(currentUser.permissions, [PERMISSIONS.MANAGED_GROUP_RESULTS_READ])) {
      const managerCourseScope = getGroupManagerCourseScopeCondition(currentUser, courses.id, []);

      const [authorizedLesson] = await this.db
        .select({ id: lessons.id, authorId: courses.authorId, courseId: courses.id })
        .from(lessons)
        .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
        .innerJoin(courses, eq(courses.id, chapters.courseId))
        .where(and(eq(lessons.id, id), managerCourseScope));

      const [ownEnrollment] = authorizedLesson
        ? await this.db
            .select({ id: studentCourses.id })
            .from(studentCourses)
            .where(
              and(
                eq(studentCourses.courseId, authorizedLesson.courseId),
                eq(studentCourses.studentId, currentUser.userId),
                eq(studentCourses.status, COURSE_ENROLLMENT.ENROLLED),
              ),
            )
            .limit(1)
        : [];

      const hasBroaderCourseAccess =
        hasAnyPermission(currentUser.permissions, [PERMISSIONS.COURSE_UPDATE]) ||
        (Boolean(ownEnrollment) &&
          hasAnyPermission(currentUser.permissions, [PERMISSIONS.LEARNING_PROGRESS_UPDATE])) ||
        (hasAnyPermission(currentUser.permissions, [PERMISSIONS.COURSE_UPDATE_OWN]) &&
          authorizedLesson?.authorId === currentUser.userId);

      isManagerPreview = !!authorizedLesson && !hasBroaderCourseAccess;

      if (
        !authorizedLesson &&
        !hasBroaderCourseAccess &&
        !hasAnyPermission(currentUser.permissions, [PERMISSIONS.COURSE_READ])
      ) {
        throw new NotFoundException("common.toast.notFound");
      }
    }

    if (
      !isManagerPreview &&
      !hasAnyPermission(currentUser.permissions, [PERMISSIONS.COURSE_READ])
    ) {
      return this.getPublicLessonById(id, language);
    }

    const effectiveUserId = userId ?? currentUser.userId;
    const isStudent = this.isLearnerOnly(currentUser.permissions);

    const isPublicCoursePreview =
      !isManagerPreview &&
      isStudent &&
      hasPermission(currentUser.permissions, PERMISSIONS.COURSE_READ) &&
      (await this.lessonRepository.getHasPublicCoursePreviewAccess(id, effectiveUserId));

    const hasLessonAccess =
      isPublicCoursePreview ||
      isManagerPreview ||
      (await this.lessonRepository.getHasLessonAccess(id, effectiveUserId, isStudent));

    if (!hasLessonAccess) throw new UnauthorizedException("common.toast.lessonAccessDenied");
    if (isStudent && !(await this.lessonRepository.isLessonInLearnerVersion(id, effectiveUserId))) {
      throw new UnauthorizedException("common.toast.lessonAccessDenied");
    }
    const learningContext = courseLearningContext.getStore();
    if (learningContext?.readOnly || isPublicCoursePreview) isManagerPreview = true;
    if (isManagerPreview && learningContext) learningContext.readOnly = true;

    const { language: actualLanguage } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.LESSON,
      id,
      language,
    );

    const basicInfo = await this.lessonRepository.getLessonProgress(id, effectiveUserId, [
      isNotNull(studentLessonProgress.isQuizPassed),
      isNotNull(studentLessonProgress.completedAt),
    ]);

    const lessonDetails = await this.lessonRepository.getLessonDetails(
      id,
      effectiveUserId,
      actualLanguage,
    );

    if (!lessonDetails) throw new NotFoundException("common.toast.notFound");

    const lesson = isPublicCoursePreview
      ? {
          ...lessonDetails,
          lessonCompleted: false,
          quizScore: null,
          updatedAt: null,
          isQuizPassed: null,
          attempts: null,
          aiMentorDetails: null,
          studentCourses: null,
          nextLessonId: null,
        }
      : lessonDetails;

    if (!isManagerPreview && isStudent && !lesson.isFreemium && !lesson.isEnrolled)
      throw new UnauthorizedException("common.toast.lessonAccessDenied");

    if (
      !isManagerPreview &&
      (lesson.type === LESSON_TYPES.QUIZ ||
        lesson.type === LESSON_TYPES.CONTENT ||
        lesson.type === LESSON_TYPES.AI_MENTOR)
    ) {
      await this.studentLessonProgressService.markLessonAsStarted(
        lesson.id,
        effectiveUserId,
        currentUser.permissions,
      );
    }

    if (lesson.type === LESSON_TYPES.CONTENT) {
      return this.getContentLessonWithResources(
        lesson,
        id,
        actualLanguage,
        isPublicCoursePreview ? undefined : effectiveUserId,
        !isPublicCoursePreview,
      );
    }

    if (
      lesson.type === LESSON_TYPES.AI_MENTOR &&
      (!isManagerPreview ||
        (isPublicCoursePreview &&
          effectiveUserId === currentUser.userId &&
          hasPermission(currentUser.permissions, PERMISSIONS.AI_USE)))
    ) {
      const { data: thread } = await this.aiService.getOrCreateLessonThread({
        lessonId: id,
        status: THREAD_STATUS.ACTIVE,
        userLanguage: actualLanguage,
        userId: effectiveUserId,
      });

      let avatarUrl = undefined;

      if (lesson.aiMentor?.avatarReferenceUrl) {
        avatarUrl = await this.fileService.getFileUrl(lesson.aiMentor.avatarReferenceUrl, {
          quality: IMAGE_QUALITY.XXS,
        });
      }

      return {
        ...lesson,
        aiMentor: {
          name: lesson.aiMentor?.name ?? "AI Mentor",
          avatarReferenceUrl: avatarUrl,
        },
        threadId: thread.id,
        userLanguage: thread.userLanguage,
        status: thread.status,
      };
    }

    if (lesson.type === LESSON_TYPES.AI_MENTOR) {
      const existingThread = isPublicCoursePreview
        ? undefined
        : await this.aiService.getExistingThreadForLesson(id, effectiveUserId);
      let avatarUrl = undefined;

      if (lesson.aiMentor?.avatarReferenceUrl) {
        avatarUrl = await this.fileService.getFileUrl(lesson.aiMentor.avatarReferenceUrl, {
          quality: IMAGE_QUALITY.XXS,
        });
      }

      return {
        ...lesson,
        aiMentor: {
          name: lesson.aiMentor?.name ?? "AI Mentor",
          avatarReferenceUrl: avatarUrl,
        },
        threadId: existingThread?.id,
        userLanguage: existingThread?.userLanguage,
        status: existingThread?.status,
      } as LessonShow;
    }

    if (lesson.type === LESSON_TYPES.EMBED) {
      const lessonResources = await this.fileService.getResourcesForEntity(
        lesson.id,
        ENTITY_TYPES.LESSON,
        RESOURCE_RELATIONSHIP_TYPES.ATTACHMENT,
        actualLanguage,
        { quality: IMAGE_QUALITY.MD },
      );

      const mappedResources = lessonResources.map((resource) => {
        const metadata = resource.metadata as LessonResourceMetadata | undefined;
        const fileName = metadata?.originalFilename;

        return {
          id: resource.id,
          fileUrl: resource.fileUrl,
          fileUrlError: Boolean((resource as ResourceWithUrlError).fileUrlError),
          contentType: resource.contentType,
          title: typeof resource.title === "string" ? resource.title : undefined,
          description: typeof resource.description === "string" ? resource.description : undefined,
          fileName,
          allowFullscreen: metadata?.allowFullscreen,
        };
      });

      return { ...lesson, lessonResources: mappedResources };
    }

    if (lesson.type === LESSON_TYPES.LIVE_TRAINING) {
      const liveTraining =
        !isPublicCoursePreview && lesson.liveTrainingId
          ? await this.liveTrainingService.getLiveTraining(
              lesson.liveTrainingId,
              actualLanguage,
              currentUser,
            )
          : null;

      return { ...lesson, liveTraining };
    }

    const questionLanguage = isPublicCoursePreview
      ? actualLanguage
      : (basicInfo?.languageAnswered ?? actualLanguage);

    const openQuizAttempt =
      lesson.type === LESSON_TYPES.QUIZ &&
      !isManagerPreview &&
      !lesson.lessonCompleted &&
      effectiveUserId === currentUser.userId
        ? await this.quizRuntimeService.findOpenAttempt(lesson.id, effectiveUserId)
        : null;

    if (
      allowLazyQuizFinalize &&
      openQuizAttempt &&
      getQuizOpenAttemptTiming(openQuizAttempt).isPastGrace &&
      (await this.tryFinalizeExpiredQuizAttempt(openQuizAttempt.id, currentUser))
    )
      return this.getLessonById(id, userId, currentUser, language, false);

    const quizDelivery =
      lesson.type === LESSON_TYPES.QUIZ
        ? await this.quizRuntimeService.getQuizForDelivery(
            lesson.id,
            questionLanguage,
            isPublicCoursePreview ? undefined : effectiveUserId,
            !isPublicCoursePreview && (lesson.lessonCompleted || lesson.isQuizAwaitingReview),
          )
        : null;
    const questionList = quizDelivery?.questions ?? [];
    const timedQuizState = {
      timeLimitMinutes: quizDelivery?.timeLimitMinutes ?? null,
      quizAttempt: openQuizAttempt ? mapQuizOpenAttemptToState(openQuizAttempt) : null,
    };

    const feedbackMode = quizDelivery?.feedbackMode ?? ASSESSMENT_FEEDBACK_MODES.FULL;
    // Master gate (preview / course toggle) hides everything; only the full mode keeps per-question
    // correctness, so score_only and none reuse the same redaction as a disabled master gate.
    const isFeedbackMasterGateOff = isPublicCoursePreview || !lesson.quizFeedbackEnabled;
    const isQuizFeedbackRedacted =
      isFeedbackMasterGateOff || feedbackMode !== ASSESSMENT_FEEDBACK_MODES.FULL;
    // The score-band message is withheld only by the master gate and the none mode (and, server-side
    // in delivery, until the attempt is fully graded); score_only still shows it.
    const feedbackMessage = isFeedbackMasterGateOff
      ? null
      : (quizDelivery?.feedbackMessage ?? null);

    const questionListWithUrls: QuestionBody[] = await Promise.all(
      questionList.map(async (question) => {
        if (!question.photoS3Key) return question;

        try {
          const signedUrl = await this.fileService.getFileUrl(question.photoS3Key, {
            quality: IMAGE_QUALITY.MD,
          });
          const questionResult = { ...question, photoS3Key: signedUrl };

          return questionResult;
        } catch (error) {
          this.logger.error(`Failed to get signed URL for ${question.photoS3Key}:`, error);
          return question;
        }
      }),
    );

    const redactedQuestionList = isQuizFeedbackRedacted
      ? questionListWithUrls.map((question) => ({
          ...question,
          passQuestion: typeof question.passQuestion === "boolean" ? false : question.passQuestion,
          solutionExplanation: null,
          reviewerFeedback: undefined,
          answerFeedback: null,
          options: question.options?.map((option) => ({
            ...option,
            isCorrect: typeof option.isCorrect === "boolean" ? false : option.isCorrect,
            matchedWord: null,
            feedback: null,
          })),
        }))
      : questionListWithUrls;

    if (lesson.lessonCompleted && isNumber(lesson.quizScore)) {
      const correctAnswerCount = questionListWithUrls.filter(
        (question) => question.passQuestion === true,
      ).length;

      const wrongAnswerCount = questionListWithUrls.length - correctAnswerCount;
      const quizDetails: QuestionDetails = {
        questions: redactedQuestionList,
        questionCount: redactedQuestionList.length,
        score: lesson.quizScore,
        correctAnswerCount,
        wrongAnswerCount,
        feedbackMessage,
      };

      return { ...lesson, ...timedQuizState, quizDetails, isQuizFeedbackRedacted };
    }

    // Partial result: counts only already graded questions, the rest waits for a reviewer.
    // Gated by the master gate only, so score_only still shows the graded count.
    if (lesson.isQuizAwaitingReview && !isFeedbackMasterGateOff) {
      const quizDetails: QuestionDetails = {
        questions: redactedQuestionList,
        questionCount: redactedQuestionList.length,
        score: null,
        correctAnswerCount: questionListWithUrls.filter(({ passQuestion }) => passQuestion === true)
          .length,
        wrongAnswerCount: questionListWithUrls.filter(({ passQuestion }) => passQuestion === false)
          .length,
        feedbackMessage,
      };

      return { ...lesson, quizDetails, isQuizFeedbackRedacted };
    }

    const quizDetails = {
      questions: redactedQuestionList,
      questionCount: redactedQuestionList.length,
      score: null,
      correctAnswerCount: null,
      wrongAnswerCount: null,
      feedbackMessage,
    };

    return { ...lesson, ...timedQuizState, quizDetails, isQuizFeedbackRedacted };
  }

  private async getPublicLessonById(
    id: UUIDType,
    language?: SupportedLanguages,
  ): Promise<LessonShow> {
    const { language: actualLanguage } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.LESSON,
      id,
      language,
    );

    const lesson = await this.lessonRepository.getPublicContentLessonDetails(id, actualLanguage);

    if (!lesson) throw new UnauthorizedException("common.toast.lessonAccessDenied");

    return this.getContentLessonWithResources(lesson, id, actualLanguage);
  }

  async evaluationQuiz(
    studentQuizAnswers: AnswerQuestionBody,
    currentUser: CurrentUserType,
  ): Promise<QuizEvaluationResult> {
    const accessCourseLessonWithDetails = await this.getQuizSubmissionAccess(
      studentQuizAnswers.lessonId,
      currentUser,
      { allowCompleted: true },
    );

    if (accessCourseLessonWithDetails.lessonIsCompleted)
      throw new ConflictException(
        await this.getClosedQuizAttemptErrorKey(
          studentQuizAnswers.lessonId,
          currentUser.userId,
          "studentLessonView.validation.quizAlreadyAnswered",
        ),
      );

    // An open attempt is finalized even if the time limit was removed after it started.
    const openAttempt = await this.quizRuntimeService.findOpenAttempt(
      studentQuizAnswers.lessonId,
      currentUser.userId,
    );

    if (!openAttempt) {
      if (await this.quizRuntimeService.getTimeLimitMinutes(studentQuizAnswers.lessonId))
        throw new ConflictException(
          await this.getClosedQuizAttemptErrorKey(
            studentQuizAnswers.lessonId,
            currentUser.userId,
            "studentLessonView.validation.quizAttemptNotStarted",
          ),
        );

      return this.gradeQuizSubmissionOrThrow(
        studentQuizAnswers,
        currentUser,
        accessCourseLessonWithDetails,
      );
    }

    // After the grace period the sent answers are ignored; only the autosaved draft counts.
    const { isPastGrace } = getQuizOpenAttemptTiming(openAttempt);
    const result = await this.gradeQuizSubmission(
      isPastGrace ? this.buildDraftSubmission(openAttempt) : studentQuizAnswers,
      currentUser,
      accessCourseLessonWithDetails,
      { attemptId: openAttempt.id, dropInvalidAnswers: isPastGrace },
    );

    // Lost the race against another finalizer (worker, lesson view or a second tab).
    if (!result)
      throw new ConflictException(
        isPastGrace
          ? "studentLessonView.validation.quizAttemptExpired"
          : "studentLessonView.validation.quizAlreadyAnswered",
      );

    return result;
  }

  async startQuizAttempt(
    { lessonId, language }: StartQuizAttemptBody,
    currentUser: CurrentUserType,
  ): Promise<StartQuizAttemptResponse> {
    const accessCourseLessonWithDetails = await this.getQuizSubmissionAccess(lessonId, currentUser);
    const openAttempt = await this.quizRuntimeService.findOpenAttempt(lessonId, currentUser.userId);

    // Not thrown: an error would roll back the finalization in this request's transaction.
    if (openAttempt && getQuizOpenAttemptTiming(openAttempt).isPastGrace) {
      await this.finalizeTimedQuizAttempt(openAttempt, currentUser, accessCourseLessonWithDetails);
      return { status: QUIZ_ATTEMPT_START_STATUSES.FINALIZED, attempt: null };
    }

    const attempt =
      openAttempt ??
      (await this.quizRuntimeService.startTimedAttempt(lessonId, currentUser.userId, language));

    // Also on resume: jobId dedupes, and a lost or failed earlier enqueue gets another chance.
    await this.scheduleQuizAttemptExpiration(attempt, currentUser);

    return {
      status: QUIZ_ATTEMPT_START_STATUSES.IN_PROGRESS,
      attempt: mapQuizOpenAttemptToState(attempt),
    };
  }

  async saveQuizAttemptDraft(
    { lessonId, attemptId, questionsAnswers }: SaveQuizAttemptDraftBody,
    currentUser: CurrentUserType,
  ): Promise<SaveQuizAttemptDraftResponse> {
    const openAttempt = await this.quizRuntimeService.findOpenAttempt(lessonId, currentUser.userId);

    if (openAttempt && openAttempt.id !== attemptId)
      throw new ConflictException("studentLessonView.validation.quizAttemptNotStarted");

    if (!openAttempt)
      throw new ConflictException(
        await this.getClosedQuizAttemptErrorKey(
          lessonId,
          currentUser.userId,
          "studentLessonView.validation.quizAttemptNotStarted",
        ),
      );

    if (getQuizOpenAttemptTiming(openAttempt).isExpired)
      throw new ConflictException("studentLessonView.validation.quizAttemptExpired");

    const savedDraft = await this.quizRuntimeService.saveDraftAnswers(
      openAttempt,
      questionsAnswers,
    );

    // The deadline passed or another request finalized the attempt between the checks and the write.
    if (!savedDraft?.draftSavedAt)
      throw new ConflictException(
        await this.getClosedQuizAttemptErrorKey(
          lessonId,
          currentUser.userId,
          "studentLessonView.validation.quizAttemptExpired",
        ),
      );

    return { draftSavedAt: new Date(savedDraft.draftSavedAt).toISOString() };
  }

  /** Background/lazy finalization of an abandoned timed attempt with its last saved draft. */
  async finalizeExpiredQuizAttempt(
    attemptId: UUIDType,
    actor: CurrentUserType,
  ): Promise<ExpiredQuizAttemptFinalization> {
    const closed = { status: QUIZ_ATTEMPT_FINALIZATION_STATUSES.CLOSED } as const;
    const openAttempt = await this.quizRuntimeService.findOpenAttemptById(attemptId);

    if (!openAttempt) return closed;

    const { isPastGrace, msUntilGraceEnds } = getQuizOpenAttemptTiming(openAttempt);

    if (!isPastGrace)
      return { status: QUIZ_ATTEMPT_FINALIZATION_STATUSES.NOT_EXPIRED, msUntilGraceEnds };

    const [accessCourseLessonWithDetails] = await this.lessonRepository.checkLessonAssignment(
      openAttempt.lessonId,
      openAttempt.learnerId,
    );

    if (
      !accessCourseLessonWithDetails ||
      accessCourseLessonWithDetails.lessonIsCompleted ||
      (!accessCourseLessonWithDetails.isAssigned && !accessCourseLessonWithDetails.isFreemium)
    ) {
      this.logger.warn(
        `Cancelling expired quiz attempt without learner access or after completion (attemptId=${attemptId}, lessonId=${openAttempt.lessonId}, learnerId=${openAttempt.learnerId})`,
      );
      await this.quizRuntimeService.cancelOpenAttempt(attemptId);
      return closed;
    }

    if (await this.isQuizAttemptSuperseded(openAttempt, accessCourseLessonWithDetails.courseId)) {
      await this.quizRuntimeService.cancelOpenAttempt(attemptId);
      return closed;
    }

    await this.finalizeTimedQuizAttempt(openAttempt, actor, accessCourseLessonWithDetails);
    return closed;
  }

  /** Whether the learner left the attempt's run, by switching course version or repeating the course. */
  private async isQuizAttemptSuperseded(
    { learnerId, learningStateId }: QuizOpenAttempt,
    courseId: UUIDType,
  ) {
    try {
      await this.courseRepetitionService.resolveWritableState(courseId, learnerId, learningStateId);
      return false;
    } catch (error) {
      if (error instanceof ConflictException) return true;
      throw error;
    }
  }

  private async finalizeTimedQuizAttempt(
    openAttempt: QuizOpenAttempt,
    actor: CurrentUserType,
    accessCourseLessonWithDetails: QuizSubmissionAccess,
  ) {
    // A null result means a concurrent finalizer won, which is equally a closed attempt.
    await courseLearningContext.run({ learningStateId: openAttempt.learningStateId }, () =>
      this.gradeQuizSubmission(
        this.buildDraftSubmission(openAttempt),
        actor,
        accessCourseLessonWithDetails,
        { attemptId: openAttempt.id, dropInvalidAnswers: true },
      ),
    );
  }

  /** The lesson view must still load when finalizing the expired attempt fails. */
  private async tryFinalizeExpiredQuizAttempt(attemptId: UUIDType, currentUser: CurrentUserType) {
    try {
      const finalization = await this.finalizeExpiredQuizAttempt(attemptId, currentUser);
      return finalization.status === QUIZ_ATTEMPT_FINALIZATION_STATUSES.CLOSED;
    } catch (error) {
      this.logger.error(
        `Lazy finalization of expired quiz attempt failed (attemptId=${attemptId}, userId=${currentUser.userId})`,
        error instanceof Error ? error.stack : String(error),
      );
      return false;
    }
  }

  private async scheduleQuizAttemptExpiration(
    attempt: QuizOpenAttempt,
    currentUser: CurrentUserType,
  ) {
    try {
      await this.queueService.enqueue<QuizAttemptExpirationJobData>(
        QUEUE_NAMES.QUIZ_ATTEMPT_EXPIRATION,
        QUIZ_ATTEMPT_EXPIRATION_JOB_NAME,
        { tenantId: currentUser.tenantId, attemptId: attempt.id, actor: currentUser },
        {
          jobId: attempt.id,
          delay: getQuizOpenAttemptTiming(attempt).msUntilGraceEnds + 1000,
          attempts: 5,
          backoff: { type: "fixed", delay: 5000 },
          removeOnComplete: true,
          removeOnFail: false,
        },
      );
    } catch (error) {
      // Lazy finalization on the next start, submit or lesson view still closes the attempt.
      this.logger.error(
        `Failed to schedule quiz attempt expiration (attemptId=${attempt.id}, lessonId=${attempt.lessonId})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** Error key for a quiz attempt that is no longer open, based on how the latest one was closed. */
  private async getClosedQuizAttemptErrorKey(
    lessonId: UUIDType,
    learnerId: UUIDType,
    fallbackKey: string,
  ) {
    const latestAttempt = await this.quizRuntimeService.findLatestAttemptByLesson(
      lessonId,
      learnerId,
    );

    if (!latestAttempt?.expiresAt) return fallbackKey;

    const graceEndsAt =
      new Date(latestAttempt.expiresAt).getTime() +
      ASSESSMENT_TIMED_ATTEMPT_SUBMIT_GRACE_SECONDS * 1000;
    const wasSubmittedInTime =
      latestAttempt.submissionStatus === ASSESSMENT_ATTEMPT_SUBMISSION_STATUSES.SUBMITTED &&
      latestAttempt.submittedAt !== null &&
      new Date(latestAttempt.submittedAt).getTime() <= graceEndsAt;

    return wasSubmittedInTime
      ? "studentLessonView.validation.quizAlreadyAnswered"
      : "studentLessonView.validation.quizAttemptExpired";
  }

  private buildDraftSubmission(openAttempt: QuizOpenAttempt): AnswerQuestionBody {
    return {
      lessonId: openAttempt.lessonId,
      language: openAttempt.language,
      questionsAnswers: openAttempt.draftAnswers ?? [],
    };
  }

  private async getQuizSubmissionAccess(
    lessonId: UUIDType,
    currentUser: CurrentUserType,
    { allowCompleted = false } = {},
  ) {
    const { userId } = currentUser;

    await this.assertStudentProgressMutationAllowed(lessonId, currentUser);

    const [accessCourseLessonWithDetails] = await this.lessonRepository.checkLessonAssignment(
      lessonId,
      userId,
    );

    if (!accessCourseLessonWithDetails) {
      throw new NotFoundException("common.toast.notFound");
    }

    if (!allowCompleted && accessCourseLessonWithDetails.lessonIsCompleted) {
      throw new ConflictException("studentLessonView.validation.quizAlreadyAnswered");
    }

    if (accessCourseLessonWithDetails.quizAwaitingReview) {
      throw new ConflictException("studentLessonView.validation.quizAwaitingReview");
    }

    if (!accessCourseLessonWithDetails.isAssigned && !accessCourseLessonWithDetails.isFreemium)
      throw new UnauthorizedException("studentLessonView.validation.lessonAssignmentRequired");

    return accessCourseLessonWithDetails;
  }

  private async gradeQuizSubmission(
    studentQuizAnswers: AnswerQuestionBody,
    currentUser: CurrentUserType,
    accessCourseLessonWithDetails: QuizSubmissionAccess,
    submissionOptions: LessonQuizSubmissionOptions = {},
  ): Promise<QuizEvaluationResult | null> {
    const { userId } = currentUser;

    return await this.db.transaction(async (trx) => {
      try {
        if (submissionOptions.attemptId) {
          // Match the lesson view's lock order before modifying the attempt or learner progress.
          await this.courseRepetitionService.lock(
            accessCourseLessonWithDetails.courseId,
            userId,
            trx,
          );
        }

        const evaluationResult = submissionOptions.attemptId
          ? await this.quizRuntimeService.finalizeTimedAttempt(
              studentQuizAnswers,
              userId,
              submissionOptions.attemptId,
              trx,
              submissionOptions,
            )
          : await this.quizRuntimeService.submitQuiz(studentQuizAnswers, userId, trx);

        if (!evaluationResult) return null;

        const { awaitingReview } = evaluationResult;

        // A pending attempt keeps the lesson incomplete; grading completes it and emits the events.
        if (awaitingReview) {
          await this.studentLessonProgressService.updateQuizProgress(
            accessCourseLessonWithDetails.chapterId,
            studentQuizAnswers.lessonId,
            userId,
            evaluationResult.questionCount,
            evaluationResult.score,
            evaluationResult.attemptNumber,
            false,
            false,
            trx,
            studentQuizAnswers.language,
          );

          return {
            correctAnswerCount: 0,
            wrongAnswerCount: 0,
            questionCount: evaluationResult.questionCount,
            score: 0,
            awaitingReview,
          };
        }

        await this.studentLessonProgressService.finishQuizProgress({
          chapterId: accessCourseLessonWithDetails.chapterId,
          courseId: accessCourseLessonWithDetails.courseId,
          lessonId: studentQuizAnswers.lessonId,
          studentId: userId,
          questionCount: evaluationResult.questionCount,
          correctAnswerCount: evaluationResult.correctAnswerCount,
          score: evaluationResult.score,
          attemptNumber: evaluationResult.attemptNumber,
          isQuizPassed: evaluationResult.passed,
          language: studentQuizAnswers.language,
          userPermissions: currentUser.permissions,
          actor: currentUser,
          isSupportMode: Boolean(currentUser.isSupportMode),
          dbInstance: trx,
        });

        return {
          correctAnswerCount: evaluationResult.correctAnswerCount,
          wrongAnswerCount: evaluationResult.wrongAnswerCount,
          questionCount: evaluationResult.questionCount,
          score: evaluationResult.score,
          awaitingReview,
        };
      } catch (error) {
        if (error instanceof HttpException) throw error;

        this.logger.error(
          `Quiz evaluation failed (lessonId=${studentQuizAnswers.lessonId}, userId=${userId}, attemptId=${submissionOptions.attemptId ?? "none"})`,
          error instanceof Error ? error.stack : String(error),
        );
        throw new ConflictException("studentLessonView.validation.quizEvaluationFailed");
      }
    });
  }

  private async gradeQuizSubmissionOrThrow(
    studentQuizAnswers: AnswerQuestionBody,
    currentUser: CurrentUserType,
    accessCourseLessonWithDetails: QuizSubmissionAccess,
  ): Promise<QuizEvaluationResult> {
    const result = await this.gradeQuizSubmission(
      studentQuizAnswers,
      currentUser,
      accessCourseLessonWithDetails,
    );

    // Untimed submissions always insert a new attempt, so a result is always returned.
    if (!result) throw new ConflictException("studentLessonView.validation.quizEvaluationFailed");

    return result;
  }

  async deleteStudentQuizAnswers(lessonId: UUIDType, currentUser: CurrentUserType): Promise<void> {
    const { userId } = currentUser;

    await this.assertStudentProgressMutationAllowed(lessonId, currentUser);

    const [accessCourseLessonWithDetails] = await this.lessonRepository.checkLessonAssignment(
      lessonId,
      userId,
    );

    if (!accessCourseLessonWithDetails) {
      throw new NotFoundException("common.toast.notFound");
    }

    if (accessCourseLessonWithDetails.quizAwaitingReview) {
      throw new ConflictException("studentLessonView.validation.quizAwaitingReview");
    }

    if (!accessCourseLessonWithDetails.lessonIsCompleted) {
      throw new ConflictException("studentLessonView.validation.quizNotAnsweredYet");
    }

    if (!accessCourseLessonWithDetails.isAssigned) {
      throw new ConflictException("studentLessonView.validation.courseEnrollmentRequired");
    }

    const quizSettings = await this.lessonRepository.getLessonSettings(lessonId);

    let attempts = accessCourseLessonWithDetails.attempts ?? 1;

    if (
      !isQuizAccessAllowed(
        attempts,
        quizSettings?.attemptsLimit,
        accessCourseLessonWithDetails.updatedAt,
        quizSettings?.quizCooldownInHours,
      )
    ) {
      throw new ConflictException("studentLessonView.validation.quizRetakeUnavailable");
    }

    attempts += 1;

    return await this.db.transaction(async (trx) => {
      try {
        await this.studentLessonProgressService.updateQuizProgress(
          accessCourseLessonWithDetails.chapterId,
          lessonId,
          userId,
          0,
          0,
          attempts,
          false,
          false,
          trx,
          null,
        );
        await this.outboxPublisher.publish(
          new LessonProgressChangedEvent({
            userId,
            courseId: accessCourseLessonWithDetails.courseId,
            lessonId,
            actor: currentUser,
          }),
          trx,
        );
      } catch (error) {
        throw new ConflictException("studentLessonView.validation.quizResetFailed");
      }
    });
  }

  private async assertStudentProgressMutationAllowed(
    lessonId: UUIDType,
    currentUser: CurrentUserType,
  ) {
    if (
      this.isLearnerOnly(currentUser.permissions) &&
      (await this.lessonRepository.getHasPublicCoursePreviewAccess(lessonId, currentUser.userId))
    ) {
      throw new ForbiddenException("studentLessonView.validation.lessonAssignmentRequired");
    }

    const { permissions } = await this.permissionsService.getUserAccess(currentUser.userId);

    const [access] = await this.db
      .select({
        isAssigned: studentCourses.id,
        isCourseAuthor: eq(courses.authorId, currentUser.userId),
        isStudentMode: courseStudentMode.id,
      })
      .from(lessons)
      .innerJoin(chapters, eq(lessons.chapterId, chapters.id))
      .innerJoin(courses, eq(courses.id, chapters.courseId))
      .leftJoin(
        studentCourses,
        and(
          eq(studentCourses.courseId, chapters.courseId),
          eq(studentCourses.studentId, currentUser.userId),
        ),
      )
      .leftJoin(
        courseStudentMode,
        and(
          eq(courseStudentMode.courseId, chapters.courseId),
          eq(courseStudentMode.userId, currentUser.userId),
        ),
      )
      .where(eq(lessons.id, lessonId));

    const hasLearnerAccess = this.canUseLearnerProgress(permissions, {
      hasEnrollment: !!access?.isAssigned,
      isCourseAuthor: !!access?.isCourseAuthor,
      isLearningModeActive: !!access?.isStudentMode,
    });

    if (!hasLearnerAccess) {
      const shouldRequireLearningMode = shouldRequireLearningModeForProgress(permissions, {
        isCourseAuthor: !!access?.isCourseAuthor,
      });

      if (!shouldRequireLearningMode) return;

      throw new ForbiddenException(LEARNING_MODE_REQUIRED_ERROR_KEY);
    }
  }

  async getLessonResource(
    req: Request,
    res: Response,
    currentUser: CurrentUserType | null,
    resourceId: UUIDType,
    preview?: FilePreviewFormat,
  ) {
    const resource = await this.resolveLessonResource(resourceId, currentUser);
    if (resource.contentType?.startsWith("audio/")) {
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
    }
    return this.streamResource(req, res, resource.reference, {
      contentType: resource.contentType,
      preview,
    });
  }

  async resolveLessonResource(resourceId: UUIDType, currentUser: CurrentUserType | null) {
    const lessonResource = await this.lessonRepository.getResource(resourceId);

    if (!lessonResource) {
      throw new NotFoundException("common.toast.notFound");
    }

    if (lessonResource.contentType?.startsWith("audio/")) {
      if (!currentUser) throw new UnauthorizedException("common.toast.lessonAccessDenied");
      if (lessonResource.tenantId !== currentUser.tenantId) {
        throw new NotFoundException("common.toast.notFound");
      }
      if (!(await this.canStreamAudioResource(resourceId, lessonResource, currentUser))) {
        throw new ForbiddenException("common.toast.lessonAccessDenied");
      }

      return lessonResource;
    }

    if (!currentUser) {
      if (!lessonResource.entityId || lessonResource.entityType !== ENTITY_TYPE.LESSON) {
        throw new NotFoundException("common.toast.notFound");
      }

      const hasPublicLessonAccess =
        await this.lessonRepository.getHasPublicContentResourceAccess(resourceId);

      if (!hasPublicLessonAccess) {
        throw new ForbiddenException("common.toast.lessonAccessDenied");
      }

      return lessonResource;
    }

    const isStudent = this.isLearnerOnly(currentUser.permissions);

    if (!lessonResource.entityId || lessonResource.entityType !== ENTITY_TYPE.LESSON) {
      if (
        hasAnyPermission(currentUser.permissions, [
          PERMISSIONS.COURSE_UPDATE,
          PERMISSIONS.COURSE_UPDATE_OWN,
        ])
      ) {
        return lessonResource;
      }

      throw new NotFoundException("common.toast.notFound");
    }

    if (!(await this.canReadLessonUsingResource(resourceId, currentUser.userId, isStudent))) {
      if (isStudent) throw new ForbiddenException("common.toast.lessonAccessDenied");

      throw new NotFoundException("common.toast.notFound");
    }

    return lessonResource;
  }

  /**
   * Course versions and separate lessons can share a resource, so access to any lesson that uses
   * it is enough.
   */
  private async canReadLessonUsingResource(
    resourceId: UUIDType,
    userId: UUIDType,
    isStudent: boolean,
  ) {
    const lessonIds = await this.lessonRepository.findLessonIdsLinkedToResource(resourceId);

    for (const lessonId of lessonIds) {
      if (await this.canReadResourceLesson(lessonId, userId, isStudent)) return true;
    }

    return false;
  }

  private async canReadResourceLesson(lessonId: UUIDType, userId: UUIDType, isStudent: boolean) {
    const [lesson] = await this.lessonRepository.checkLessonAssignment(lessonId, userId);

    if (!lesson) return false;
    if (!isStudent) return true;
    if (!(await this.lessonRepository.isLessonInLearnerVersion(lessonId, userId))) return false;

    return (
      lesson.isAssigned ||
      lesson.isFreemium ||
      (await this.lessonRepository.getHasPublicCoursePreviewAccess(lessonId, userId))
    );
  }

  /**
   * Audio is never public: only content managers, the uploader of an unsaved editor upload,
   * course authors, in-scope group managers, and learners with lesson access may stream it.
   */
  private async canStreamAudioResource(
    resourceId: UUIDType,
    audioResource: { entityId: UUIDType | null; uploadedBy: UUIDType | null },
    currentUser: CurrentUserType,
  ) {
    if (hasPermission(currentUser.permissions, PERMISSIONS.COURSE_UPDATE)) return true;

    const isOwnUnsavedUpload =
      !audioResource.entityId && audioResource.uploadedBy === currentUser.userId;

    if (
      hasPermission(currentUser.permissions, PERMISSIONS.COURSE_UPDATE_OWN) &&
      isOwnUnsavedUpload
    ) {
      return true;
    }

    const audioLessons = await this.lessonRepository.getAudioResourceLessons(
      resourceId,
      currentUser,
    );

    for (const audioLesson of audioLessons) {
      if (await this.canStreamAudioLesson(audioLesson, currentUser)) return true;
    }

    return false;
  }

  private async canStreamAudioLesson(
    audioLesson: AudioResourceLesson,
    { permissions, userId }: CurrentUserType,
  ) {
    if (
      hasPermission(permissions, PERMISSIONS.MANAGED_GROUP_RESULTS_READ) &&
      audioLesson.isManagerPreview
    ) {
      return true;
    }

    if (
      hasPermission(permissions, PERMISSIONS.COURSE_UPDATE_OWN) &&
      audioLesson.authorId === userId
    ) {
      return true;
    }

    const isLearnerReachable =
      hasPermission(permissions, PERMISSIONS.COURSE_READ) &&
      audioLesson.status === COURSE_STATUSES.PUBLISHED &&
      !audioLesson.isArchived &&
      (audioLesson.isEnrolled || audioLesson.isFreemium);

    if (
      !audioLesson.isEnrolled &&
      hasPermission(permissions, PERMISSIONS.COURSE_READ) &&
      (await this.lessonRepository.getHasPublicCoursePreviewAccess(audioLesson.lessonId, userId))
    )
      return true;

    if (!isLearnerReachable) return false;
    if (!(await this.lessonRepository.isLessonInLearnerVersion(audioLesson.lessonId, userId)))
      return false;

    return this.lessonRepository.getHasLessonAccess(audioLesson.lessonId, userId, true);
  }

  private async streamResource(
    req: Request,
    res: Response,
    reference: string,
    options?: FilePreviewOptions,
  ) {
    const file = await this.fileService.getFileDeliveryWithPreview(reference, {
      ...options,
      range: req.headers.range,
    });

    if (file.type === FILE_DELIVERY_TYPE.REDIRECT) {
      return res.redirect(file.url);
    }

    if (!file || !file.stream) throw new Error("Error fetching file stream");
    streamFileToResponse(res, file);
  }

  async getLessons(
    currentUser: CurrentUserType,
    filters: LessonsFilters,
    language: SupportedLanguages,
  ): Promise<EnrolledLessonWithSearch[]> {
    return this.lessonRepository.getLessonsByRole(currentUser, filters, language);
  }

  private hasOnlyVideo(contentCount: Record<string, number>) {
    return contentCount.video === 1 && Object.keys(contentCount).length === 1;
  }

  private async getContentLessonWithResources(
    lesson: LessonShow,
    id: UUIDType,
    actualLanguage: SupportedLanguages,
    userId?: UUIDType | null,
    repairAssetRelations = true,
  ): Promise<LessonShow> {
    let lessonResources = await this.fileService.getResourcesForEntity(
      id,
      ENTITY_TYPES.LESSON,
      RESOURCE_RELATIONSHIP_TYPES.ATTACHMENT,
      actualLanguage,
      { quality: IMAGE_QUALITY.MD },
    );

    const attachedResourceReferences = new Set(
      lessonResources.flatMap((resource) => [resource.id, resource.resourceEntityId]),
    );
    const hasMissingResourceRelation = extractLessonResourceIds(lesson.description ?? "").some(
      (resourceId) => !attachedResourceReferences.has(resourceId),
    );

    if (hasMissingResourceRelation && repairAssetRelations) {
      await this.resourceLibraryService.syncLessonAssetRelations(id);
      lessonResources = await this.fileService.getResourcesForEntity(
        id,
        ENTITY_TYPES.LESSON,
        RESOURCE_RELATIONSHIP_TYPES.ATTACHMENT,
        actualLanguage,
        { quality: IMAGE_QUALITY.MD },
      );
    }

    const videoResourceEntityIds = lessonResources
      .filter((resource) => resource.contentType?.startsWith("video/") && resource.resourceEntityId)
      .map((resource) => resource.resourceEntityId);

    const videoProgressRows =
      userId && videoResourceEntityIds.length > 0
        ? await this.lessonVideoProgressService.getProgressForResources({
            lessonId: id,
            studentId: userId,
            resourceEntityIds: videoResourceEntityIds,
          })
        : [];

    const videoProgressByResourceEntityId = new Map(
      videoProgressRows.map((progress) => [progress.resourceEntityId, progress]),
    );

    const audioResourceEntityIds = lessonResources
      .filter((resource) => resource.contentType?.startsWith("audio/") && resource.resourceEntityId)
      .map((resource) => resource.resourceEntityId);

    const audioProgressRows =
      userId && audioResourceEntityIds.length > 0
        ? await this.lessonAudioProgressService.getProgressForResources({
            lessonId: id,
            studentId: userId,
            resourceEntityIds: audioResourceEntityIds,
          })
        : [];

    const audioProgressByResourceEntityId = new Map(
      audioProgressRows.map((progress) => [progress.resourceEntityId, progress]),
    );

    const videoProcessingStatusByReference =
      await this.hostedVideoStatusService.findProcessingStatusesInCurrentTenant(
        lessonResources
          .filter((resource) => resource.contentType?.startsWith("video/"))
          .map((resource) => resource.reference),
      );

    const mappedResources = lessonResources.map((resource) => ({
      id: resource.id,
      resourceEntityId: resource.resourceEntityId,
      fileUrl: resource.fileUrl,
      fileUrlError: Boolean((resource as ResourceWithUrlError).fileUrlError),
      contentType: resource.contentType,
      title: typeof resource.title === "string" ? resource.title : undefined,
      description: typeof resource.description === "string" ? resource.description : undefined,
      provider: resource.contentType?.startsWith("video/")
        ? getVideoProviderFromReference(resource.reference)
        : undefined,
      videoProcessingStatus: videoProcessingStatusByReference.get(resource.reference),
      videoProgress: resource.resourceEntityId
        ? videoProgressByResourceEntityId.get(resource.resourceEntityId)
        : undefined,
      audioProgress: resource.resourceEntityId
        ? audioProgressByResourceEntityId.get(resource.resourceEntityId)
        : undefined,
    }));

    const {
      html: updatedDescription,
      contentCount,
      hasAutoplayTrigger,
      videos,
    } = injectResourcesIntoContent(lesson.description, mappedResources, {
      resourceIdRegex: createLessonResourceIdRegex(),
      trackNodeTypes: ["video", "audio", "image", "presentation", "downloadable-file"],
      convertImageAnchors: false,
    });

    const hasVideo = this.hasOnlyVideo(contentCount);

    return {
      ...lesson,
      description: updatedDescription ?? lesson.description,
      hasOnlyVideo: hasVideo,
      hasVideo: contentCount.video > 0,
      hasTrackedVideo: videoResourceEntityIds.length > 0,
      hasTrackedAudio: audioResourceEntityIds.length > 0,
      hasAutoplayTrigger,
      videos,
    };
  }

  private isLearnerOnly(permissions: PermissionKey[]) {
    return !permissions.includes(PERMISSIONS.LEARNING_MODE_USE);
  }

  private canUseLearnerProgress(
    permissions: PermissionKey[],
    access: { hasEnrollment: boolean; isCourseAuthor: boolean; isLearningModeActive: boolean },
  ) {
    return canTrackLessonProgress(permissions, access);
  }

  // async studentAnswerOnQuestion(
  //   questionId: UUIDType,
  //   studentId: UUIDType,
  //   isCorrect: boolean,
  //   trx?: PostgresJsDatabase<typeof schema>,
  // ) {
  //   await this.db.insert(studentQuestionAnswers).values({
  //     questionId,
  //     studentId,
  //     answer: isCorrect,
  //   });
  // }

  // async clearQuizProgress(courseId: UUIDType, lessonId: UUIDType, userId: UUIDType) {
  //   const [accessCourseLessons] = await this.chapterRepository.checkLessonAssignment(
  //     courseId,
  //     lessonId,
  //     userId,
  //   );

  //   if (!accessCourseLessons)
  //     throw new UnauthorizedException("You don't have assignment to this lesson");

  //   const quizProgress = await this.chapterRepository.lessonProgress(
  //     courseId,
  //     lessonId,
  //     userId,
  //     true,
  //   );

  //   if (!quizProgress) throw new NotFoundException("Lesson progress not found");

  //   try {
  //     return await this.db.transaction(async (trx) => {
  //       const questionIds = await this.chapterRepository.getQuestionsIdsByLessonId(lessonId);

  //       await this.chapterRepository.retireQuizProgress(courseId, lessonId, userId, trx);

  //       await this.chapterRepository.removeQuestionsAnswer(
  //         courseId,
  //         lessonId,
  //         questionIds,
  //         userId,
  //         trx,
  //       );

  //       await this.chapterRepository.removeStudentCompletedLessonItems(
  //         courseId,
  //         lessonId,
  //         userId,
  //         trx,
  //       );

  //       return true;
  //     });
  //   } catch (error) {
  //     return false;
  //   }
  // }
}
