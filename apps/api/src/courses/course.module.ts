import { forwardRef, Module } from "@nestjs/common";

import { AiModule } from "src/ai/ai.module";
import { AnnouncementsModule } from "src/announcements/announcements.module";
import { AutomationDefinitionStorageModule } from "src/automations/automation-definition-storage.module";
import { BunnyStreamModule } from "src/bunny/bunnyStream.module";
import { CertificatesModule } from "src/certificates/certificates.module";
import { ChapterModule } from "src/chapter/chapter.module";
import { EmailModule } from "src/common/emails/emails.module";
import { ManagingTenantAdminGuard } from "src/common/guards/managing-tenant-admin.guard";
import { CourseTransferModule } from "src/course-transfer/course-transfer.module";
import { CourseDurationModule } from "src/courses/duration/course-duration.module";
import { CourseHandler } from "src/courses/handlers/course.handler";
import { MasterCourseSyncHandler } from "src/courses/master-course/master-course-sync.handler";
import { FileModule } from "src/file/files.module";
import { SearchIndexModule } from "src/global-search/search-index.module";
import { LearningTimeModule } from "src/learning-time/learning-time.module";
import { LessonModule } from "src/lesson/lesson.module";
import { LocalizationModule } from "src/localization/localization.module";
import { LocalizationService } from "src/localization/localization.service";
import { NativeArchiveModule } from "src/native-archive/native-archive.module";
import { PermissionsModule } from "src/permissions/permissions.module";
import { S3Module } from "src/s3/s3.module";
import { SettingsModule } from "src/settings/settings.module";
import { StatisticsModule } from "src/statistics/statistics.module";
import { StripeModule } from "src/stripe/stripe.module";
import { UserModule } from "src/user/user.module";
import { WebSocketModule } from "src/websocket";

import { CourseActivitySnapshotService } from "./authoring/course-activity-snapshot.service";
import { CourseBulkEditingController } from "./authoring/course-bulk-editing.controller";
import { CourseBulkEditingRepository } from "./authoring/course-bulk-editing.repository";
import { CourseBulkEditingService } from "./authoring/course-bulk-editing.service";
import { CourseDeletionController } from "./authoring/course-deletion.controller";
import { CourseDeletionRepository } from "./authoring/course-deletion.repository";
import { CourseDeletionService } from "./authoring/course-deletion.service";
import { CourseEditingRepository } from "./authoring/course-editing.repository";
import { CourseEditingService } from "./authoring/course-editing.service";
import { CourseFeaturePolicyService } from "./authoring/course-feature-policy.service";
import { CourseSlugService } from "./authoring/course-slug.service";
import { CourseCatalogController } from "./catalog/course-catalog.controller";
import { CourseCatalogRepository } from "./catalog/course-catalog.repository";
import { CourseCatalogService } from "./catalog/course-catalog.service";
import { CourseController } from "./course.controller";
import { CourseCron } from "./course.cron";
import { CourseService } from "./course.service";
import { CourseLearnerDashboardController } from "./dashboard/course-learner-dashboard.controller";
import { CourseLearnerDashboardRepository } from "./dashboard/course-learner-dashboard.repository";
import { CourseLearnerDashboardService } from "./dashboard/course-learner-dashboard.service";
import { CourseDueDateNotificationRepository } from "./due-dates/course-due-date-notification.repository";
import { CourseDueDateNotificationService } from "./due-dates/course-due-date-notification.service";
import { CourseDueDateReminderEmailHandler } from "./due-dates/course-due-date-reminder-email.handler";
import { GroupCourseDueDateCalendarService } from "./due-dates/group-course-due-date-calendar.service";
import { CourseDuplicationController } from "./duplication/course-duplication.controller";
import { CourseDuplicationQueueService } from "./duplication/course-duplication.queue.service";
import { CourseDuplicationRepository } from "./duplication/course-duplication.repository";
import { CourseDuplicationService } from "./duplication/course-duplication.service";
import { CourseDuplicationWorker } from "./duplication/course-duplication.worker";
import { CourseEnrollmentController } from "./enrollment/course-enrollment.controller";
import { CourseEnrollmentRepository } from "./enrollment/course-enrollment.repository";
import { CourseEnrollmentService } from "./enrollment/course-enrollment.service";
import { CourseTranslationJobService } from "./languages/course-translation-job.service";
import { CourseTranslationRequestedHandler } from "./languages/course-translation-requested.handler";
import { CourseTranslationRunRepository } from "./languages/course-translation-run.repository";
import { CourseTranslationController } from "./languages/course-translation.controller";
import { CourseTranslationRepository } from "./languages/course-translation.repository";
import { CourseTranslationService } from "./languages/course-translation.service";
import { CourseTranslationWorker } from "./languages/course-translation.worker";
import { CourseStudentModeController } from "./learning-mode/course-student-mode.controller";
import { CourseStudentModeRepository } from "./learning-mode/course-student-mode.repository";
import { CourseStudentModeService } from "./learning-mode/course-student-mode.service";
import { MasterCourseController } from "./master-course/master-course.controller";
import { MasterCourseQueueService } from "./master-course/master-course.queue.service";
import { MasterCourseRepository } from "./master-course/master-course.repository";
import { MasterCourseService } from "./master-course/master-course.service";
import { MasterCourseWorker } from "./master-course/master-course.worker";
import { CourseLessonMediaService } from "./media/course-lesson-media.service";
import { CourseMediaUrlService } from "./media/course-media-url.service";
import { CourseMediaRepository } from "./media/course-media.repository";
import { NewPublicCourseNotificationHandler } from "./new-public-course/new-public-course-notification.handler";
import { NewPublicCourseNotificationRepository } from "./new-public-course/new-public-course-notification.repository";
import { NewPublicCourseNotificationService } from "./new-public-course/new-public-course-notification.service";
import { CourseDetailRepository } from "./overview/course-detail.repository";
import { CourseDetailService } from "./overview/course-detail.service";
import { CourseAuthorRepository } from "./ownership/course-author.repository";
import { CourseAuthorService } from "./ownership/course-author.service";
import { CourseOwnershipController } from "./ownership/course-ownership.controller";
import { CourseScormExportController } from "./scorm-export/course-scorm-export.controller";
import { CourseScormExportModule } from "./scorm-export/course-scorm-export.module";
import { CourseStatisticsController } from "./statistics/course-statistics.controller";
import { CourseStatisticsRepository } from "./statistics/course-statistics.repository";
import { CourseStatisticsService } from "./statistics/course-statistics.service";

@Module({
  imports: [
    PermissionsModule,
    CourseTransferModule,
    CourseDurationModule,
    CourseScormExportModule,
    NativeArchiveModule,
    BunnyStreamModule,
    FileModule,
    StatisticsModule,
    forwardRef(() => ChapterModule),
    forwardRef(() => LessonModule),
    LearningTimeModule,
    S3Module,
    SettingsModule,
    LocalizationModule,
    CertificatesModule,
    AnnouncementsModule,
    AutomationDefinitionStorageModule,
    EmailModule,
    SearchIndexModule,
    AiModule,
    forwardRef(() => StripeModule),
    forwardRef(() => UserModule),
    WebSocketModule,
  ],
  controllers: [
    CourseController,
    CourseBulkEditingController,
    CourseDeletionController,
    CourseCatalogController,
    CourseLearnerDashboardController,
    CourseDuplicationController,
    CourseEnrollmentController,
    CourseTranslationController,
    CourseStudentModeController,
    MasterCourseController,
    CourseOwnershipController,
    CourseScormExportController,
    CourseStatisticsController,
  ],
  providers: [
    CourseService,
    CourseFeaturePolicyService,
    CourseDuplicationQueueService,
    CourseDuplicationRepository,
    CourseDuplicationService,
    CourseDuplicationWorker,
    CourseSlugService,
    GroupCourseDueDateCalendarService,
    CourseHandler,
    CourseDueDateReminderEmailHandler,
    LocalizationService,
    CourseCron,
    MasterCourseService,
    MasterCourseRepository,
    CourseTranslationRepository,
    CourseTranslationRunRepository,
    CourseTranslationJobService,
    CourseTranslationRequestedHandler,
    CourseTranslationWorker,
    CourseTranslationService,
    CourseDueDateNotificationRepository,
    CourseDueDateNotificationService,
    NewPublicCourseNotificationRepository,
    NewPublicCourseNotificationService,
    NewPublicCourseNotificationHandler,
    CourseAuthorRepository,
    CourseAuthorService,
    CourseStudentModeRepository,
    CourseStudentModeService,
    CourseStatisticsRepository,
    CourseStatisticsService,
    CourseEnrollmentRepository,
    CourseEnrollmentService,
    CourseEditingRepository,
    CourseActivitySnapshotService,
    CourseEditingService,
    CourseBulkEditingRepository,
    CourseBulkEditingService,
    CourseDeletionRepository,
    CourseDeletionService,
    CourseMediaRepository,
    CourseMediaUrlService,
    CourseCatalogRepository,
    CourseCatalogService,
    CourseLessonMediaService,
    CourseDetailRepository,
    CourseDetailService,
    CourseLearnerDashboardRepository,
    CourseLearnerDashboardService,
    MasterCourseQueueService,
    MasterCourseWorker,
    MasterCourseSyncHandler,
    ManagingTenantAdminGuard,
  ],
  exports: [
    CourseService,
    CourseFeaturePolicyService,
    CourseSlugService,
    CourseTranslationService,
    MasterCourseService,
    MasterCourseRepository,
  ],
})
export class CourseModule {}
