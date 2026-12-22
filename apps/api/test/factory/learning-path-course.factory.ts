import { faker } from "@faker-js/faker";
import { Factory } from "fishery";

import { learningPathCourses } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

type LearningPathCourseTest = Omit<InferInsertModel<typeof learningPathCourses>, "tenantId">;

export const createLearningPathCourseFactory = (db: DatabasePg) =>
  Factory.define<LearningPathCourseTest, never, InferSelectModel<typeof learningPathCourses>>(
    ({ onCreate }) => {
      onCreate(async (learningPathCourse) => {
        const [inserted] = await db
          .insert(learningPathCourses)
          .values(learningPathCourse)
          .returning();

        return inserted;
      });

      return {
        id: faker.string.uuid(),
        learningPathId: "",
        courseId: "",
        displayOrder: 1,
      };
    },
  );
