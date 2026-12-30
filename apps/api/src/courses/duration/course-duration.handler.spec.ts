import { SUPPORTED_LANGUAGES } from "@repo/shared";

import { CourseDurationRefreshRequestedEvent, UpdateLessonEvent } from "src/events";

import { CourseDurationHandler } from "./course-duration.handler";

describe("CourseDurationHandler", () => {
  it("refreshes the imported course when a durable refresh event is handled", async () => {
    const refreshCourseDurationEstimates = jest.fn().mockResolvedValue(undefined);
    const handler = new CourseDurationHandler(
      { refreshCourseDurationEstimates } as never,
      {} as never,
    );

    const courseId = "course-id" as never;
    await handler.handleOutboxEvent(new CourseDurationRefreshRequestedEvent({ courseId }));

    expect(refreshCourseDurationEstimates).toHaveBeenCalledWith(courseId);
  });

  it.each([true, false])(
    "refreshes durations only for inline body edits (changed %s)",
    async (descriptionChanged) => {
      const refreshCourseDurationEstimates = jest.fn();
      const getCourseIdByLessonId = jest.fn().mockResolvedValue([{ courseId: "course-id" }]);
      const handler = new CourseDurationHandler(
        { refreshCourseDurationEstimates } as never,
        { getCourseIdByLessonId } as never,
      );
      await handler.handleOutboxEvent(
        new UpdateLessonEvent({
          lessonId: "lesson-id" as never,
          actor: {} as never,
          previousLessonData: null,
          updatedLessonData: null,
          inline: { language: SUPPORTED_LANGUAGES.EN, revision: 2, descriptionChanged },
        }),
      );
      expect(refreshCourseDurationEstimates).toHaveBeenCalledTimes(descriptionChanged ? 1 : 0);
      expect(getCourseIdByLessonId).toHaveBeenCalledTimes(descriptionChanged ? 1 : 0);
    },
  );
});
