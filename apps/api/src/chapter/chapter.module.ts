import { forwardRef, Module } from "@nestjs/common";

import { CourseModule } from "src/courses/course.module";
import { FileModule } from "src/file/files.module";
import { LessonModule } from "src/lesson/lesson.module";
import { LocalizationModule } from "src/localization/localization.module";

import { AdminChapterService } from "./adminChapter.service";
import { ChapterController } from "./chapter.controller";
import { ChapterService } from "./chapter.service";
import { FreeCourseFreemiumChaptersHandler } from "./handlers/free-course-freemium-chapters.handler";
import { AdminChapterRepository } from "./repositories/adminChapter.repository";
import { ChapterRepository } from "./repositories/chapter.repository";

@Module({
  imports: [FileModule, LessonModule, LocalizationModule, forwardRef(() => CourseModule)],
  controllers: [ChapterController],
  providers: [
    ChapterService,
    AdminChapterService,
    ChapterRepository,
    AdminChapterRepository,
    FreeCourseFreemiumChaptersHandler,
  ],
  exports: [ChapterRepository, AdminChapterService, AdminChapterRepository],
})
export class ChapterModule {}
