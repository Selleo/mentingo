import type { BoundToolActor } from "./mcp-native-read.types";
import type { McpToolRunner } from "./mcp-tool-runner.types";
import type { McpUploadGrantService } from "./mcp-upload-grant.service";
import type { McpRevisionEntity } from "./mcp.types";
import type { FEATURES, LessonTypes } from "@repo/shared";
import type { ArticlesService } from "src/articles/services/articles.service";
import type { CategoryService } from "src/category/category.service";
import type { AdminChapterService } from "src/chapter/adminChapter.service";
import type { AdminChapterRepository } from "src/chapter/repositories/adminChapter.repository";
import type { DatabasePg } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { CourseService } from "src/courses/course.service";
import type { CourseTranslationService } from "src/courses/languages/course-translation.service";
import type { FileService } from "src/file/file.service";
import type { LearningPathCourseService } from "src/learning-path/services/learning-path-course.service";
import type { LearningPathService } from "src/learning-path/services/learning-path.service";
import type { AiJudgeConfigurationGenerationService } from "src/lesson/ai-judge-configuration/ai-judge-configuration-generation.service";
import type { AiJudgeConfigurationService } from "src/lesson/ai-judge-configuration/ai-judge-configuration.service";
import type { AiMentorConfigurationService } from "src/lesson/ai-mentor-configuration/services/ai-mentor-configuration.service";
import type { AdminLessonService } from "src/lesson/services/adminLesson.service";
import type { NewsService } from "src/news/news.service";
import type { QAService } from "src/qa/services/qa.service";
import type { QuizAuthoringService } from "src/quiz/services/quiz-authoring.service";
import type { ResourceLibraryService } from "src/resource-library/resource-library.service";
import type { SettingsService } from "src/settings/settings.service";

export type McpGuardedFeature =
  | typeof FEATURES.QA
  | typeof FEATURES.ARTICLES
  | typeof FEATURES.NEWS
  | typeof FEATURES.LIVE_TRAINING;

type CourseLanguage = Parameters<CourseService["getBetaCourseById"]>[1];
type CourseLesson = NonNullable<
  Awaited<ReturnType<CourseService["getBetaCourseById"]>>["chapters"][number]["lessons"]
>[number];

/** Everything an MCP tool registrar needs, already bound to the connected actor. */
export type McpToolRegistrationContext = {
  actor: BoundToolActor;
  run: McpToolRunner;
  db: DatabasePg;
  articlesService: ArticlesService;
  aiJudgeConfigurationService: AiJudgeConfigurationService;
  aiJudgeConfigurationGenerationService: AiJudgeConfigurationGenerationService;
  aiMentorConfigurationService: AiMentorConfigurationService;
  categoryService: CategoryService;
  chapterRepository: AdminChapterRepository;
  chapterService: AdminChapterService;
  courseService: CourseService;
  courseTranslationService: CourseTranslationService;
  fileService: FileService;
  learningPathService: LearningPathService;
  learningPathCourseService: LearningPathCourseService;
  lessonService: AdminLessonService;
  newsService: NewsService;
  qaService: QAService;
  quizAuthoringService: QuizAuthoringService;
  resourceLibraryService: ResourceLibraryService;
  settingsService: SettingsService;
  uploadGrantService: McpUploadGrantService;
  actorAllowsTool: (actor: BoundToolActor, name: string) => boolean;
  assertFeatureEnabled: (feature: McpGuardedFeature) => Promise<void>;
  assertLearningPathsEnabled: () => Promise<void>;
  assertLessonInCourse: (
    courseId: string,
    chapterId: string,
    lessonId: string,
    language: CourseLanguage,
    user: CurrentUserType,
  ) => Promise<void>;
  assertLessonType: (
    courseId: string,
    chapterId: string,
    lessonId: string,
    language: CourseLanguage,
    expectedType: LessonTypes,
    user: CurrentUserType,
  ) => Promise<CourseLesson>;
  getRevision: (entity: McpRevisionEntity, id: string) => Promise<string>;
  withExpectedRevision: <T>(
    entity: McpRevisionEntity,
    id: string,
    expectedRevision: string,
    operation: () => Promise<T>,
  ) => Promise<T>;
  withExpectedLearningPathRevision: <T>(
    pathId: string,
    expectedRevision: string,
    operation: () => Promise<T>,
  ) => Promise<T>;
};
