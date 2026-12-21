import { Module } from "@nestjs/common";

import { CertificatesModule } from "src/certificates/certificates.module";
import { LocalizationModule } from "src/localization/localization.module";
import { LocalizationService } from "src/localization/localization.service";
import { StatisticsModule } from "src/statistics/statistics.module";

import { CourseProgressRecountHandler } from "./handlers/course-progress-recount.handler";
import { CourseProgressRepository } from "./repositories/course-progress.repository";
import { LessonProgressAccessRepository } from "./repositories/lesson-progress-access.repository";
import { LessonProgressRepository } from "./repositories/lesson-progress.repository";
import { CourseCompletionService } from "./services/course-completion.service";
import { CourseProgressRecountService } from "./services/course-progress-recount.service";
import { LessonProgressAccessService } from "./services/lesson-progress-access.service";
import { StudentLessonProgressController } from "./studentLessonProgress.controller";
import { StudentLessonProgressService } from "./studentLessonProgress.service";
import { CourseProgressRecountWorker } from "./workers/course-progress-recount.worker";

@Module({
  imports: [StatisticsModule, CertificatesModule, LocalizationModule],
  controllers: [StudentLessonProgressController],
  providers: [
    StudentLessonProgressService,
    CourseProgressRecountHandler,
    CourseProgressRecountService,
    CourseProgressRecountWorker,
    LessonProgressAccessService,
    CourseCompletionService,
    LessonProgressRepository,
    LessonProgressAccessRepository,
    CourseProgressRepository,
    LocalizationService,
  ],
  exports: [StudentLessonProgressService, CourseCompletionService, LessonProgressAccessService],
})
export class StudentLessonProgressModule {}
