import { Injectable } from "@nestjs/common";

import { LearningPathProgressRepository } from "../repositories/learning-path-progress.repository";

import type { LearningPathProgressState } from "../learning-path.types";
import type { UUIDType } from "src/common";

@Injectable()
export class LearningPathProgressService {
  constructor(private readonly learningPathProgressRepository: LearningPathProgressRepository) {}

  async getLearningPathProgressState(
    learningPathId: UUIDType,
    studentId: UUIDType,
  ): Promise<LearningPathProgressState> {
    const [courses, enrollment] = await Promise.all([
      this.learningPathProgressRepository.getLearningPathCoursesWithDetails(learningPathId),
      this.learningPathProgressRepository.getStudentLearningPathEnrollment(
        learningPathId,
        studentId,
      ),
    ]);

    const studentCourseProgressRows =
      await this.learningPathProgressRepository.getStudentCourseProgressByCourseIds(
        studentId,
        courses.map(({ courseId }) => courseId),
      );

    return {
      courses,
      studentCourseProgressRows,
      isEnrolled: Boolean(enrollment),
    };
  }
}
