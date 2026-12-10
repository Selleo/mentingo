import { Module } from "@nestjs/common";

import { CourseTransferModule } from "src/course-transfer/course-transfer.module";
import { CourseDurationModule } from "src/courses/duration/course-duration.module";
import { SearchIndexModule } from "src/global-search/search-index.module";
import { SettingsModule } from "src/settings/settings.module";

import { CourseVersionLifecycleService } from "./course-version-lifecycle.service";
import { CourseVersionController } from "./course-version.controller";

@Module({
  imports: [CourseTransferModule, CourseDurationModule, SearchIndexModule, SettingsModule],
  controllers: [CourseVersionController],
  providers: [CourseVersionLifecycleService],
})
export class CourseVersionLifecycleModule {}
