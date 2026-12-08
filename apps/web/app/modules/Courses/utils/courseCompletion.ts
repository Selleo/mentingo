import type { GetCourseResponse } from "~/api/generated-api";

type CourseCompletionState = Pick<GetCourseResponse["data"], "isCompleted" | "learningState">;

/** The learner has finished the attempt they are on; a repetition in progress is not finished yet. */
export const isCourseAttemptCompleted = ({ isCompleted, learningState }: CourseCompletionState) =>
  isCompleted && !learningState?.repetition;
