import { moveMediaProgressToRun } from "../course-version-switch.utils";

const SOURCE_LESSON_ID = "source-lesson";
const NEW_LESSON_ID = "new-lesson";
const NEW_RUN_ID = "new-run";
const VIDEO_FILE = { reference: "lesson/video.mp4", contentType: "video/mp4" };

const playedVideo = (resourceId: string) => ({
  progress: {
    id: `progress-${resourceId}`,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    lessonId: SOURCE_LESSON_ID,
    resourceEntityId: `source-link-${resourceId}`,
    learningStateId: "source-run",
  },
  resourceId,
  ...VIDEO_FILE,
});

const newVideo = (resourceId: string) => ({
  lessonId: NEW_LESSON_ID,
  resourceId,
  resourceEntityId: `new-link-${resourceId}`,
  ...VIDEO_FILE,
});

const moveToNewRun = (playedResourceIds: string[], newResourceIds: string[]) =>
  moveMediaProgressToRun(playedResourceIds.map(playedVideo), {
    newRunId: NEW_RUN_ID,
    newLessonIdBySourceLessonId: new Map([[SOURCE_LESSON_ID, NEW_LESSON_ID]]),
    newLessonLinks: newResourceIds.map(newVideo),
  }).map(({ resourceEntityId }) => resourceEntityId);

describe("moveMediaProgressToRun", () => {
  it.each([
    {
      title: "finds a shared resource by its ID, even when another attachment has the same file",
      playedResourceIds: ["shared"],
      newResourceIds: ["copy", "shared"],
      expectedLinks: ["new-link-shared"],
    },
    {
      title: "finds the only copy of the file when the resource is not shared",
      playedResourceIds: ["original"],
      newResourceIds: ["copy"],
      expectedLinks: ["new-link-copy"],
    },
    {
      title: "leaves progress out when the new lesson has several copies of the file",
      playedResourceIds: ["original"],
      newResourceIds: ["copy", "other-copy"],
      expectedLinks: [],
    },
    {
      title: "leaves progress out when several played attachments could mean the only copy",
      playedResourceIds: ["original", "other-original"],
      newResourceIds: ["copy"],
      expectedLinks: [],
    },
    {
      title: "never moves two attachments to one when only one of them is shared",
      playedResourceIds: ["shared", "original"],
      newResourceIds: ["shared"],
      expectedLinks: ["new-link-shared"],
    },
  ])("$title", ({ playedResourceIds, newResourceIds, expectedLinks }) => {
    expect(moveToNewRun(playedResourceIds, newResourceIds)).toEqual(expectedLinks);
  });
});
