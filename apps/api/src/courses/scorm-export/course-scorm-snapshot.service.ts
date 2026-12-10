import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  ASSESSMENT_FEEDBACK_MODES,
  ASSESSMENT_QUESTION_TYPES,
  ENTITY_TYPES,
  SCORM_PACKAGE_ENTITY_TYPE,
  SCORM_PACKAGE_STATUS,
} from "@repo/shared";
import { and, asc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { groupBy } from "lodash";

import { DatabasePg } from "src/common";
import {
  COURSE_VERSION_VIEWERS,
  chaptersOfCourseVersion,
} from "src/course-versions/course-version.sql";
import { RESOURCE_RELATIONSHIP_TYPES } from "src/file/file.constants";
import { LESSON_TYPES } from "src/lesson/lesson.type";
import { LocalizationService } from "src/localization/localization.service";
import { ENTITY_TYPE } from "src/localization/localization.types";
import { BLANK_ANSWER_MARKER_REGEX } from "src/questions/fill-in-the-blanks.utils";
import { extractResourceIdsFromRichText } from "src/resource-library/resource-library.utils";
import { SettingsService } from "src/settings/settings.service";
import {
  categories,
  chapters,
  courses,
  lessons,
  assessmentQuestionChoiceOptions,
  assessmentQuestionBlanks,
  assessmentQuestionBlankAnswerSets,
  assessmentQuestionTrueFalseStatements,
  assessmentQuestionDragAndDropOptions,
  assessmentQuestionMatchingPairs,
  assessmentQuestions,
  assessments,
  resourceEntity,
  resources,
  scormPackages,
  scormScos,
} from "src/storage/schema";

import { SCORM_EXPORTABLE_LESSON_TYPES } from "./course-scorm-export.constants";
import { CourseScormSnapshotRepository } from "./course-scorm-snapshot.repository";

import type {
  CourseScormBuildLessonsByIdOptions,
  CourseScormLessonAssetRow,
  CourseScormLessonRow,
  CourseScormQuizQuestionRow,
  CourseScormQuizOptionRow,
  CourseScormScoRow,
  CourseScormSnapshotResult,
  CourseScormValidateRequiredAssetsOptions,
} from "./course-scorm-export.types";
import type { CoursesSettings } from "../types/settings";
import type {
  ScormExportAssetReference,
  ScormExportChapterSnapshot,
  ScormExportLessonSnapshot,
} from "@repo/scorm-export-generator";
import type { SupportedLanguages } from "@repo/shared";
import type { UUIDType } from "src/common";

@Injectable()
export class CourseScormSnapshotService {
  private readonly logger = new Logger(CourseScormSnapshotService.name);

  constructor(
    @Inject("DB") private readonly db: DatabasePg,
    private readonly localizationService: LocalizationService,
    private readonly settingsService: SettingsService,
    private readonly courseScormSnapshotRepository: CourseScormSnapshotRepository,
  ) {}

  async buildSnapshot(
    courseId: UUIDType,
    requestedLanguage?: SupportedLanguages,
  ): Promise<CourseScormSnapshotResult> {
    const course = await this.getCourse(courseId, requestedLanguage);

    if (!course) {
      throw new NotFoundException("adminCourseView.scormExport.error.courseNotFound");
    }

    const { language } = await this.localizationService.getBaseLanguage(
      ENTITY_TYPE.COURSE,
      courseId,
      requestedLanguage,
    );

    const [chapterRows, allLessonRows, globalSettings] = await Promise.all([
      this.getChapters(courseId, language),
      this.getCourseLessons(courseId, language),
      this.getGlobalExportSettings(),
    ]);

    const lessonRows = allLessonRows.filter((lesson) => this.isExportableLessonType(lesson.type));

    if (!lessonRows.length) {
      throw new BadRequestException("adminCourseView.scormExport.error.noExportableLessons");
    }

    const lessonIds = lessonRows.map((lesson) => lesson.id);
    const [
      linkedLessonAssets,
      referencedContentLessonAssets,
      quizQuestions,
      quizOptions,
      scormScoRows,
    ] = await Promise.all([
      this.getLessonAssets(lessonIds, language),
      this.getReferencedContentLessonAssets(lessonRows, language),
      this.getQuizQuestions(lessonIds, language),
      this.getQuizOptions(lessonIds, language),
      this.getScormScoRows(lessonIds, language),
    ]);
    const lessonAssets = this.dedupeLessonAssets([
      ...linkedLessonAssets,
      ...referencedContentLessonAssets,
    ]);

    this.validateRequiredAssets({
      lessonRows,
      lessonAssets,
      quizQuestions,
      scormScoRows,
    });

    const lessonsById = this.buildLessonsById({
      lessonRows,
      lessonAssets,
      quizQuestions,
      quizOptions,
      scormScoRows,
      language,
    });

    const chaptersSnapshot: ScormExportChapterSnapshot[] = chapterRows.map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      displayOrder: chapter.displayOrder,
      lessonIds: lessonRows
        .filter((lesson) => lesson.chapterId === chapter.id)
        .map((lesson) => lesson.id),
    }));

    return {
      authorId: course.authorId,
      snapshot: {
        id: course.id,
        title: course.title,
        description: course.description,
        category: course.category,
        language,
        thumbnail: this.buildCourseThumbnailAsset(course.thumbnailReference),
        theme: {
          primaryColor: globalSettings.primaryColor,
          contrastColor: globalSettings.contrastColor,
        },
        logo: this.buildAppLogoAsset(globalSettings.platformSimpleLogoS3Key),
        settings: {
          quizFeedbackEnabled: Boolean(course.settings?.quizFeedbackEnabled),
        },
        chapters: chaptersSnapshot,
        lessons: lessonsById,
      },
    };
  }

  private async getCourse(courseId: UUIDType, language?: SupportedLanguages) {
    const [course] = await this.db
      .select({
        id: courses.id,
        title: this.localizationService.getLocalizedSqlField(courses.title, language),
        description: this.localizationService.getLocalizedSqlField(courses.description, language),
        category: this.localizationService.getLocalizedSqlField(
          categories.title,
          language,
          categories,
        ),
        authorId: courses.authorId,
        settings: sql<CoursesSettings>`${courses.settings}`,
        thumbnailReference: courses.thumbnailS3Key,
      })
      .from(courses)
      .leftJoin(categories, eq(categories.id, courses.categoryId))
      .where(eq(courses.id, courseId));

    return course;
  }

  private async getChapters(courseId: UUIDType, language: SupportedLanguages) {
    return this.db
      .select({
        id: chapters.id,
        title: this.localizationService.getLocalizedSqlField(chapters.title, language),
        displayOrder: chapters.displayOrder,
      })
      .from(chapters)
      .innerJoin(courses, eq(courses.id, chapters.courseId))
      .where(chaptersOfCourseVersion(courseId, COURSE_VERSION_VIEWERS.PUBLISHED))
      .orderBy(chapters.displayOrder);
  }

  private async getCourseLessons(courseId: UUIDType, language: SupportedLanguages) {
    return this.db
      .select({
        id: lessons.id,
        chapterId: lessons.chapterId,
        title: this.localizationService.getLocalizedSqlField(lessons.title, language),
        description: this.localizationService.getLocalizedSqlField(lessons.description, language),
        type: sql<string>`${lessons.type}`,
        displayOrder: lessons.displayOrder,
        thresholdScore: lessons.thresholdScore,
        feedbackMode: assessments.feedbackMode,
      })
      .from(lessons)
      .leftJoin(assessments, eq(assessments.lessonId, lessons.id))
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .innerJoin(courses, eq(courses.id, chapters.courseId))
      .where(chaptersOfCourseVersion(courseId, COURSE_VERSION_VIEWERS.PUBLISHED))
      .orderBy(chapters.displayOrder, lessons.displayOrder);
  }

  private async getGlobalExportSettings() {
    const imageS3Keys = await this.settingsService.getImageS3Keys();
    return {
      platformSimpleLogoS3Key: imageS3Keys.platformSimpleLogoS3Key,
      primaryColor: imageS3Keys.primaryColor,
      contrastColor: imageS3Keys.contrastColor,
    };
  }

  private async getLessonAssets(lessonIds: UUIDType[], language: SupportedLanguages) {
    if (!lessonIds.length) return [];

    return this.db
      .select({
        lessonId: resourceEntity.entityId,
        id: resources.id,
        reference: resources.reference,
        contentType: resources.contentType,
        metadata: resources.metadata,
        title: this.localizationService.getLocalizedSqlField(resources.title, language),
      })
      .from(resources)
      .innerJoin(resourceEntity, eq(resourceEntity.resourceId, resources.id))
      .innerJoin(lessons, eq(lessons.id, resourceEntity.entityId))
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .innerJoin(courses, eq(courses.id, chapters.courseId))
      .where(
        and(
          inArray(resourceEntity.entityId, lessonIds),
          eq(resourceEntity.entityType, ENTITY_TYPES.LESSON),
          eq(resourceEntity.relationshipType, RESOURCE_RELATIONSHIP_TYPES.ATTACHMENT),
          eq(resources.archived, false),
        ),
      )
      .orderBy(resources.createdAt);
  }

  private async getReferencedContentLessonAssets(
    lessonRows: CourseScormLessonRow[],
    language: SupportedLanguages,
  ): Promise<CourseScormLessonAssetRow[]> {
    const resourceIdsByLessonId = new Map<UUIDType, UUIDType[]>();

    for (const lesson of lessonRows) {
      if (lesson.type !== LESSON_TYPES.CONTENT) continue;

      const resourceIds = extractResourceIdsFromRichText(lesson.description ?? "") as UUIDType[];
      if (resourceIds.length) resourceIdsByLessonId.set(lesson.id, [...new Set(resourceIds)]);
    }

    const resourceIds = [...new Set(Array.from(resourceIdsByLessonId.values()).flat())];
    if (!resourceIds.length) return [];

    const resourceRows = await this.courseScormSnapshotRepository.getActiveResourceAssetsByIds(
      resourceIds,
      language,
    );
    const resourcesById = new Map(resourceRows.map((resource) => [resource.id, resource]));

    return Array.from(resourceIdsByLessonId.entries()).flatMap(([lessonId, ids]) =>
      ids.flatMap((resourceId) => {
        const resource = resourcesById.get(resourceId);
        if (!resource) return [];

        return {
          lessonId,
          ...resource,
        };
      }),
    );
  }

  private dedupeLessonAssets(lessonAssets: CourseScormLessonAssetRow[]) {
    return Array.from(
      new Map(lessonAssets.map((asset) => [`${asset.lessonId}:${asset.id}`, asset])).values(),
    );
  }

  private async getQuizQuestions(lessonIds: UUIDType[], language: SupportedLanguages) {
    if (!lessonIds.length) return [];

    return this.db
      .select({
        id: assessmentQuestions.id,
        lessonId: assessments.lessonId,
        type: assessmentQuestions.questionType,
        title: this.localizationService.getLocalizedSqlField(assessmentQuestions.title, language),
        description: this.localizationService.getLocalizedSqlField(
          assessmentQuestions.description,
          language,
        ),
        solutionExplanation: sql<string | null>`NULL`,
        displayOrder: assessmentQuestions.displayOrder,
        photoS3Key: resources.reference,
        scoringMode: assessmentQuestions.scoringMode,
      })
      .from(assessmentQuestions)
      .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
      .innerJoin(lessons, eq(lessons.id, assessments.lessonId))
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .innerJoin(courses, eq(courses.id, chapters.courseId))
      .leftJoin(
        resourceEntity,
        and(
          eq(resourceEntity.entityId, assessmentQuestions.id),
          eq(resourceEntity.entityType, ENTITY_TYPES.ASSESSMENT_QUESTION),
          eq(resourceEntity.relationshipType, RESOURCE_RELATIONSHIP_TYPES.PROMPT_IMAGE),
        ),
      )
      .leftJoin(
        resources,
        and(eq(resources.id, resourceEntity.resourceId), eq(resources.archived, false)),
      )
      .where(inArray(assessments.lessonId, lessonIds))
      .orderBy(assessmentQuestions.displayOrder);
  }

  private async getQuizOptions(lessonIds: UUIDType[], language: SupportedLanguages) {
    if (!lessonIds.length) return [];

    const [choiceOptions, trueFalseStatements, blankAnswers, dragOptions, matchingPairs] =
      await Promise.all([
        this.db
          .select({
            id: assessmentQuestionChoiceOptions.id,
            questionId: assessmentQuestionChoiceOptions.questionId,
            title: assessmentQuestionChoiceOptions.label,
            isCorrect: assessmentQuestionChoiceOptions.isCorrect,
            displayOrder: assessmentQuestionChoiceOptions.displayOrder,
            matchedWord: sql<string | null>`NULL`,
            targetBlankId: sql<UUIDType | null>`NULL`,
          })
          .from(assessmentQuestionChoiceOptions)
          .innerJoin(
            assessmentQuestions,
            eq(assessmentQuestions.id, assessmentQuestionChoiceOptions.questionId),
          )
          .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
          .where(
            and(
              inArray(assessments.lessonId, lessonIds),
              eq(assessmentQuestionChoiceOptions.language, language),
            ),
          ),
        this.db
          .select({
            id: assessmentQuestionBlanks.id,
            questionId: assessmentQuestionBlanks.questionId,
            title: assessmentQuestionBlankAnswerSets.preferredAnswer,
            isCorrect: sql<boolean>`TRUE`,
            displayOrder: sql<number>`0`,
            matchedWord: assessmentQuestionBlankAnswerSets.preferredAnswer,
            targetBlankId: assessmentQuestionBlanks.id,
          })
          .from(assessmentQuestionBlankAnswerSets)
          .innerJoin(
            assessmentQuestionBlanks,
            eq(assessmentQuestionBlanks.id, assessmentQuestionBlankAnswerSets.blankId),
          )
          .innerJoin(
            assessmentQuestions,
            eq(assessmentQuestions.id, assessmentQuestionBlanks.questionId),
          )
          .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
          .where(
            and(
              inArray(assessments.lessonId, lessonIds),
              eq(assessmentQuestionBlankAnswerSets.language, language),
            ),
          ),
        this.db
          .select({
            id: assessmentQuestionTrueFalseStatements.id,
            questionId: assessmentQuestionTrueFalseStatements.questionId,
            title: assessmentQuestionTrueFalseStatements.statement,
            isCorrect: assessmentQuestionTrueFalseStatements.correctValue,
            displayOrder: assessmentQuestionTrueFalseStatements.displayOrder,
            matchedWord: sql<string | null>`NULL`,
            targetBlankId: sql<UUIDType | null>`NULL`,
          })
          .from(assessmentQuestionTrueFalseStatements)
          .innerJoin(
            assessmentQuestions,
            eq(assessmentQuestions.id, assessmentQuestionTrueFalseStatements.questionId),
          )
          .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
          .where(
            and(
              inArray(assessments.lessonId, lessonIds),
              eq(assessmentQuestionTrueFalseStatements.language, language),
            ),
          ),
        this.db
          .select({
            id: assessmentQuestionDragAndDropOptions.id,
            questionId: assessmentQuestionDragAndDropOptions.questionId,
            title: assessmentQuestionDragAndDropOptions.label,
            isCorrect: sql<boolean>`false`,
            displayOrder: assessmentQuestionDragAndDropOptions.displayOrder,
            matchedWord: sql<string | null>`NULL`,
            targetBlankId: assessmentQuestionDragAndDropOptions.targetBlankId,
          })
          .from(assessmentQuestionDragAndDropOptions)
          .innerJoin(
            assessmentQuestions,
            eq(assessmentQuestions.id, assessmentQuestionDragAndDropOptions.questionId),
          )
          .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
          .where(
            and(
              inArray(assessments.lessonId, lessonIds),
              eq(assessmentQuestionDragAndDropOptions.language, language),
            ),
          ),
        this.db
          .select({
            id: assessmentQuestionMatchingPairs.id,
            questionId: assessmentQuestionMatchingPairs.questionId,
            title: assessmentQuestionMatchingPairs.prompt,
            isCorrect: sql<boolean>`TRUE`,
            displayOrder: assessmentQuestionMatchingPairs.displayOrder,
            matchedWord: assessmentQuestionMatchingPairs.match,
            targetBlankId: sql<UUIDType | null>`NULL`,
          })
          .from(assessmentQuestionMatchingPairs)
          .innerJoin(
            assessmentQuestions,
            eq(assessmentQuestions.id, assessmentQuestionMatchingPairs.questionId),
          )
          .innerJoin(assessments, eq(assessments.id, assessmentQuestions.assessmentId))
          .where(
            and(
              inArray(assessments.lessonId, lessonIds),
              eq(assessmentQuestionMatchingPairs.language, language),
            ),
          ),
      ]);

    return [
      ...choiceOptions,
      ...trueFalseStatements,
      ...blankAnswers,
      ...dragOptions,
      ...matchingPairs,
    ].sort((first, second) => (first.displayOrder ?? 0) - (second.displayOrder ?? 0));
  }

  private buildQuizSolutionExplanation(
    question: CourseScormQuizQuestionRow,
    options: CourseScormQuizOptionRow[],
  ) {
    if (
      question.type === ASSESSMENT_QUESTION_TYPES.FILL_IN_THE_BLANKS_TEXT ||
      question.type === ASSESSMENT_QUESTION_TYPES.FILL_IN_THE_BLANKS_DND
    ) {
      if (!question.description) return null;

      const answersByBlankId = new Map(
        options
          .filter((option) => option.targetBlankId)
          .map((option) => [option.targetBlankId, option.title]),
      );

      let unresolved = false;

      const explanation = question.description.replace(
        BLANK_ANSWER_MARKER_REGEX,
        (marker, blankId: string) => {
          const answer = answersByBlankId.get(blankId);

          if (!answer) {
            unresolved = true;
            return marker;
          }

          return `<strong>${answer}</strong>`;
        },
      );

      return unresolved ? null : explanation;
    }

    const correctAnswers = options
      .filter((option) => option.isCorrect)
      .map((option) =>
        question.type === ASSESSMENT_QUESTION_TYPES.MATCHING
          ? `${option.title} – ${option.matchedWord ?? ""}`
          : option.title,
      );
    return correctAnswers.length ? `Correct answer: ${correctAnswers.join(", ")}` : null;
  }

  private async getScormScoRows(
    lessonIds: UUIDType[],
    language: SupportedLanguages,
  ): Promise<CourseScormScoRow[]> {
    if (!lessonIds.length) return [];

    return this.db
      .select({
        ...getTableColumns(scormScos),
        packageLanguage: scormPackages.language,
        extractedFilesReference: scormPackages.extractedFilesReference,
      })
      .from(scormPackages)
      .innerJoin(scormScos, eq(scormScos.packageId, scormPackages.id))
      .innerJoin(lessons, eq(lessons.id, scormScos.lessonId))
      .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
      .innerJoin(courses, eq(courses.id, chapters.courseId))
      .where(
        and(
          inArray(scormScos.lessonId, lessonIds),
          sql`(
            (${scormPackages.entityType} = ${SCORM_PACKAGE_ENTITY_TYPE.LESSON} AND ${scormPackages.entityId} = ${lessons.id})
            OR (${scormPackages.entityType} = ${SCORM_PACKAGE_ENTITY_TYPE.COURSE} AND ${scormPackages.entityId} = ${courses.id})
          )`,
          eq(scormPackages.status, SCORM_PACKAGE_STATUS.READY),
          sql`(${scormPackages.language} = ${language} OR ${scormPackages.language} = ${courses.baseLanguage})`,
        ),
      )
      .orderBy(
        sql`CASE WHEN ${scormPackages.language} = ${language} THEN 0 ELSE 1 END`,
        asc(scormScos.displayOrder),
      );
  }

  private buildLessonsById({
    lessonRows,
    lessonAssets,
    quizQuestions,
    quizOptions,
    scormScoRows,
    language,
  }: CourseScormBuildLessonsByIdOptions): Record<string, ScormExportLessonSnapshot> {
    const assetsByLessonId = groupBy(lessonAssets, (asset) => asset.lessonId);
    const questionsByLessonId = groupBy(quizQuestions, (question) => question.lessonId);
    const optionsByQuestionId = groupBy(quizOptions, (option) => option.questionId);
    const scormScosByLessonId = groupBy(scormScoRows, (sco) => sco.lessonId);

    return lessonRows.reduce<Record<string, ScormExportLessonSnapshot>>((acc, lesson) => {
      if (lesson.type === LESSON_TYPES.CONTENT) {
        acc[lesson.id] = {
          id: lesson.id,
          title: lesson.title,
          type: LESSON_TYPES.CONTENT,
          displayOrder: lesson.displayOrder,
          html: lesson.description ?? "",
          assets: (assetsByLessonId[lesson.id] ?? []).map((asset) =>
            this.buildLessonAssetReference(asset),
          ),
        };
      }

      if (lesson.type === LESSON_TYPES.QUIZ) {
        acc[lesson.id] = {
          id: lesson.id,
          title: lesson.title,
          type: LESSON_TYPES.QUIZ,
          displayOrder: lesson.displayOrder,
          passingScorePercent: lesson.thresholdScore,
          feedbackMode: lesson.feedbackMode ?? ASSESSMENT_FEEDBACK_MODES.FULL,
          questions: (questionsByLessonId[lesson.id] ?? [])
            .filter((question) => question.type !== ASSESSMENT_QUESTION_TYPES.SCALE_1_5)
            .map((question) => ({
              id: question.id,
              type: question.type,
              scoringMode: question.scoringMode,
              title: question.title,
              description: question.description,
              solutionExplanation:
                question.solutionExplanation ??
                this.buildQuizSolutionExplanation(question, optionsByQuestionId[question.id] ?? []),
              displayOrder: question.displayOrder,
              options: (optionsByQuestionId[question.id] ?? []).map((option) => ({
                id: option.id,
                title: option.title,
                displayOrder: option.displayOrder,
                isCorrect: option.isCorrect,
                matchedWord: option.matchedWord,
              })),
              correctOptionIds: (optionsByQuestionId[question.id] ?? [])
                .filter((option) => option.isCorrect)
                .map((option) => option.id),
              assets: question.photoS3Key ? [this.buildQuestionAssetReference(question)] : [],
            })),
        };
      }

      if (lesson.type === LESSON_TYPES.EMBED) {
        const [embedResource] = assetsByLessonId[lesson.id] ?? [];
        const metadata = this.getResourceMetadata(embedResource?.metadata);

        acc[lesson.id] = {
          id: lesson.id,
          title: lesson.title,
          type: LESSON_TYPES.EMBED,
          displayOrder: lesson.displayOrder,
          url: embedResource?.reference ?? "",
          allowFullscreen: Boolean(metadata?.allowFullscreen),
        };
      }

      if (lesson.type === LESSON_TYPES.SCORM) {
        const availableLessonScos = scormScosByLessonId[lesson.id] ?? [];
        const exactLanguagePackageId = availableLessonScos.find(
          (sco) => sco.packageLanguage === language,
        )?.packageId;
        const selectedPackageId = exactLanguagePackageId ?? availableLessonScos.at(0)?.packageId;
        const lessonScos = availableLessonScos.filter((sco) => sco.packageId === selectedPackageId);
        const packageMetadata = lessonScos.at(0);

        if (!packageMetadata) return acc;

        acc[lesson.id] = {
          id: lesson.id,
          title: lesson.title,
          type: LESSON_TYPES.SCORM,
          displayOrder: lesson.displayOrder,
          packageId: packageMetadata.packageId,
          extractedFilesReference: packageMetadata.extractedFilesReference,
          scos: lessonScos.map((sco) => ({
            id: sco.id,
            title: sco.title,
            identifier: sco.identifier,
            identifierRef: sco.identifierRef,
            resourceIdentifier: sco.resourceIdentifier,
            href: sco.href,
            launchPath: this.stripExtractedFilesReference(
              sco.extractedFilesReference,
              sco.launchPath,
            ),
            files: this.getScormResourceFiles(sco.resourceMetadataJson),
            displayOrder: sco.displayOrder,
            isVisible: sco.isVisible,
          })),
        };
      }

      return acc;
    }, {});
  }

  private buildCourseThumbnailAsset(reference: string | null): ScormExportAssetReference | null {
    if (!reference) return null;

    return {
      id: "course-thumbnail",
      type: "thumbnail",
      sourceReference: reference,
      packagePath: `assets/course/thumbnail/${this.referenceFilename(reference)}`,
    };
  }

  private buildAppLogoAsset(reference: string | null): ScormExportAssetReference | null {
    if (!reference) return null;

    return {
      id: "app-logo",
      type: "logo",
      sourceReference: reference,
      packagePath: `assets/branding/logo/${this.referenceFilename(reference)}`,
    };
  }

  private buildLessonAssetReference(asset: CourseScormLessonAssetRow): ScormExportAssetReference {
    return {
      id: asset.id,
      type: this.isVideoAsset(asset) ? "video" : "contentResource",
      sourceReference: asset.reference,
      packagePath: `assets/lessons/${asset.lessonId}/${this.assetPackageFilename(asset)}`,
      contentType: this.isBunnyReference(asset.reference) ? "video/mp4" : asset.contentType,
    };
  }

  private buildQuestionAssetReference(
    question: CourseScormQuizQuestionRow,
  ): ScormExportAssetReference {
    return {
      id: `${question.id}-image`,
      type: "quizResource",
      sourceReference: question.photoS3Key ?? "",
      packagePath: `assets/questions/${question.id}/${this.referenceFilename(
        question.photoS3Key ?? "question-image",
      )}`,
    };
  }

  private validateRequiredAssets({
    lessonRows,
    lessonAssets,
    quizQuestions,
    scormScoRows,
  }: CourseScormValidateRequiredAssetsOptions) {
    const lessonAssetsByLessonId = groupBy(lessonAssets, (asset) => asset.lessonId);
    const scormScosByLessonId = groupBy(scormScoRows, (sco) => sco.lessonId);

    for (const asset of lessonAssets) {
      if (!asset.reference) {
        this.logger.error({
          message: "SCORM export missing asset: lesson asset row has no reference",
          lessonId: asset.lessonId,
          resourceId: asset.id,
          contentType: asset.contentType,
          title: asset.title,
        });
        throw new BadRequestException("adminCourseView.scormExport.error.missingAsset");
      }
    }

    for (const question of quizQuestions) {
      if (question.photoS3Key === "") {
        this.logger.error({
          message: "SCORM export missing asset: quiz question photo reference is empty",
          questionId: question.id,
          lessonId: question.lessonId,
          questionType: question.type,
        });
        throw new BadRequestException("adminCourseView.scormExport.error.missingAsset");
      }
    }

    for (const lesson of lessonRows) {
      if (lesson.type === LESSON_TYPES.CONTENT) {
        this.validateContentLessonResources(lesson, lessonAssetsByLessonId[lesson.id] ?? []);
      }

      if (lesson.type === LESSON_TYPES.EMBED) {
        const [embedResource] = lessonAssetsByLessonId[lesson.id] ?? [];
        if (!embedResource?.reference) {
          this.logger.error({
            message: "SCORM export missing asset: embed lesson has no attachment reference",
            lessonId: lesson.id,
            lessonTitle: lesson.title,
            foundAssets: (lessonAssetsByLessonId[lesson.id] ?? []).map((asset) => ({
              resourceId: asset.id,
              reference: asset.reference,
              contentType: asset.contentType,
            })),
          });
          throw new BadRequestException("adminCourseView.scormExport.error.missingAsset");
        }
      }

      if (lesson.type === LESSON_TYPES.SCORM && !scormScosByLessonId[lesson.id]?.length) {
        this.logger.error({
          message: "SCORM export missing asset: SCORM lesson has no ready SCO rows",
          lessonId: lesson.id,
          lessonTitle: lesson.title,
        });
        throw new BadRequestException("adminCourseView.scormExport.error.missingAsset");
      }
    }
  }

  private validateContentLessonResources(
    lesson: CourseScormLessonRow,
    lessonAssets: CourseScormLessonAssetRow[],
  ) {
    const referencedResourceIds = extractResourceIdsFromRichText(lesson.description ?? "");
    if (!referencedResourceIds.length) return;

    const availableResourceIds = new Set(lessonAssets.map((asset) => asset.id));
    const hasMissingResource = referencedResourceIds.some(
      (resourceId) => !availableResourceIds.has(resourceId),
    );

    if (hasMissingResource) {
      this.logger.error({
        message:
          "SCORM export missing asset: content references resources not linked as lesson attachments",
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        referencedResourceIds,
        availableAttachmentResourceIds: [...availableResourceIds],
        missingResourceIds: referencedResourceIds.filter(
          (resourceId) => !availableResourceIds.has(resourceId),
        ),
        foundAssets: lessonAssets.map((asset) => ({
          resourceId: asset.id,
          reference: asset.reference,
          contentType: asset.contentType,
          title: asset.title,
        })),
      });
      throw new BadRequestException("adminCourseView.scormExport.error.missingAsset");
    }
  }

  private isExportableLessonType(type: string) {
    return SCORM_EXPORTABLE_LESSON_TYPES.has(type);
  }

  private getResourceMetadata(metadata: unknown): { allowFullscreen?: boolean } | null {
    if (!metadata || typeof metadata !== "object") return null;
    return metadata as { allowFullscreen?: boolean };
  }

  private assetPackageFilename(asset: CourseScormLessonAssetRow) {
    if (this.isBunnyReference(asset.reference)) {
      return `${asset.id}.mp4`;
    }

    return this.referenceFilename(asset.reference);
  }

  private isVideoAsset(asset: CourseScormLessonAssetRow) {
    return this.isBunnyReference(asset.reference) || asset.contentType.startsWith("video/");
  }

  private isBunnyReference(reference: string) {
    return reference.startsWith("bunny-");
  }

  private referenceFilename(reference: string) {
    const [pathWithoutQuery] = reference.split("?");
    const filename = pathWithoutQuery?.split("/").filter(Boolean).at(-1);
    return filename || "asset";
  }

  private getScormResourceFiles(resourceMetadataJson: unknown) {
    if (!resourceMetadataJson || typeof resourceMetadataJson !== "object") return [];

    const files = (resourceMetadataJson as { files?: unknown }).files;
    if (!Array.isArray(files)) return [];

    return files.filter((file): file is string => typeof file === "string" && Boolean(file));
  }

  private stripExtractedFilesReference(extractedFilesReference: string, launchPath: string) {
    const extractedPrefix = `${extractedFilesReference}/`;

    if (!launchPath.startsWith(extractedPrefix)) {
      return launchPath;
    }

    return launchPath.slice(extractedPrefix.length);
  }
}
