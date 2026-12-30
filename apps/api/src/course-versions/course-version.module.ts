import { Global, Module } from "@nestjs/common";

import { CourseVersionRepository } from "./course-version.repository";
import { CourseVersionService } from "./course-version.service";

@Global()
@Module({
  providers: [CourseVersionRepository, CourseVersionService],
  exports: [CourseVersionService, CourseVersionRepository],
})
export class CourseVersionModule {}
