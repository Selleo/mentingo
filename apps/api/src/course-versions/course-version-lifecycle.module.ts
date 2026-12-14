import { Module } from "@nestjs/common";

import { EmailModule } from "src/common/emails/emails.module";
import { CourseTransferModule } from "src/course-transfer/course-transfer.module";
import { CourseDurationModule } from "src/courses/duration/course-duration.module";
import { SearchIndexModule } from "src/global-search/search-index.module";
import { LocalizationModule } from "src/localization/localization.module";
import { NotificationsModule } from "src/notifications/notifications.module";
import { SettingsModule } from "src/settings/settings.module";
import { StudentLessonProgressModule } from "src/studentLessonProgress/studentLessonProgress.module";

import { CourseVersionForcedSwitchService } from "./course-version-forced-switch.service";
import { CourseVersionHistoryService } from "./course-version-history.service";
import { CourseVersionLifecycleService } from "./course-version-lifecycle.service";
import { CourseVersionRunRepository } from "./course-version-run.repository";
import { CourseVersionSwitchService } from "./course-version-switch.service";
import { CourseVersionController } from "./course-version.controller";
import { CourseVersionSwitchRequestedHandler } from "./handlers/course-version-switch-requested.handler";
import { CourseVersionSwitchedEmailHandler } from "./handlers/course-version-switched-email.handler";
import { CourseVersionSwitchWorker } from "./workers/course-version-switch.worker";

@Module({
  imports: [
    CourseTransferModule,
    CourseDurationModule,
    EmailModule,
    LocalizationModule,
    NotificationsModule,
    SearchIndexModule,
    SettingsModule,
    StudentLessonProgressModule,
  ],
  controllers: [CourseVersionController],
  providers: [
    CourseVersionLifecycleService,
    CourseVersionHistoryService,
    CourseVersionSwitchService,
    CourseVersionForcedSwitchService,
    CourseVersionRunRepository,
    CourseVersionSwitchRequestedHandler,
    CourseVersionSwitchedEmailHandler,
    CourseVersionSwitchWorker,
  ],
  exports: [CourseVersionLifecycleService],
})
export class CourseVersionLifecycleModule {}
