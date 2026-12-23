import { COURSE_QUERY_KEY } from "../queries/admin/useBetaCourse";
import { queryClient } from "../queryClient";

import {
  reorderCachedCourse,
  restoreCachedCourses,
  withChapterMoved,
  withLessonMoved,
} from "./courseCurriculumOrder";

const COURSE_ID = "2b0e8a4e-5f43-4d0c-9f1e-6c1d1b7a0f10";
const VERSION_ID = "9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f";

const lessonsOf = (...ids: string[]) => ids.map((id, index) => ({ id, displayOrder: index + 1 }));

const course = () => ({
  title: "Safety",
  chapters: [
    { id: "chapter-1", displayOrder: 1, lessons: lessonsOf("lesson-1", "lesson-2", "lesson-3") },
    { id: "chapter-2", displayOrder: 2, lessons: lessonsOf("lesson-4") },
  ],
});

const editableKey = (language: string) => [COURSE_QUERY_KEY, { id: COURSE_ID, language }];
const versionKey = [
  COURSE_QUERY_KEY,
  { id: COURSE_ID, language: "pl", courseVersionId: VERSION_ID },
];

const cachedLessonIds = (queryKey: unknown[]) => {
  const response = queryClient.getQueryData<{ data: ReturnType<typeof course> }>(queryKey);

  return response?.data.chapters[0].lessons.map(({ id }) => id);
};

describe("course curriculum order", () => {
  afterEach(() => queryClient.clear());

  it("moves a lesson within its chapter and numbers the chapter's lessons again", () => {
    expect(withLessonMoved(course(), "lesson-3", 1).chapters).toEqual([
      { id: "chapter-1", displayOrder: 1, lessons: lessonsOf("lesson-3", "lesson-1", "lesson-2") },
      { id: "chapter-2", displayOrder: 2, lessons: lessonsOf("lesson-4") },
    ]);
  });

  it("moves a chapter and numbers the chapters again", () => {
    expect(
      withChapterMoved(course(), "chapter-2", 1).chapters.map(({ id, displayOrder }) => ({
        id,
        displayOrder,
      })),
    ).toEqual([
      { id: "chapter-2", displayOrder: 1 },
      { id: "chapter-1", displayOrder: 2 },
    ]);
  });

  it("shows the new order in every language of the editable course and puts it back on failure", async () => {
    queryClient.setQueryData(editableKey("pl"), { data: course() });
    queryClient.setQueryData(editableKey("en"), { data: course() });
    queryClient.setQueryData(versionKey, { data: course() });

    const cachedCourses = await reorderCachedCourse(COURSE_ID, (editableCourse) =>
      withLessonMoved(editableCourse, "lesson-1", 3),
    );
    const reorderedLessonIds = [editableKey("pl"), editableKey("en"), versionKey].map(
      cachedLessonIds,
    );
    restoreCachedCourses(cachedCourses);

    expect(reorderedLessonIds).toEqual([
      ["lesson-2", "lesson-3", "lesson-1"],
      ["lesson-2", "lesson-3", "lesson-1"],
      ["lesson-1", "lesson-2", "lesson-3"],
    ]);
    expect(cachedLessonIds(editableKey("pl"))).toEqual(["lesson-1", "lesson-2", "lesson-3"]);
  });
});
