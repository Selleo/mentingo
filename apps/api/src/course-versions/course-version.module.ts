import { Global, Module } from "@nestjs/common";

import { SettingsModule } from "src/settings/settings.module";

import { CourseVersionRepository } from "./course-version.repository";
import { CourseVersionService } from "./course-version.service";

@Global()
@Module({
  imports: [SettingsModule],
  providers: [CourseVersionRepository, CourseVersionService],
  exports: [CourseVersionService, CourseVersionRepository],
})
export class CourseVersionModule {}
