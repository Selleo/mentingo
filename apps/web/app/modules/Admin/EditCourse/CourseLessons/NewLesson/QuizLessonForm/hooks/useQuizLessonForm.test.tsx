import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LessonType, type Chapter, type Lesson } from "~/modules/Admin/EditCourse/EditCourse.types";

import { useQuizLessonForm } from "./useQuizLessonForm";

const updateQuizLesson = vi.hoisted(() => vi.fn());

vi.mock("@remix-run/react", () => ({ useParams: () => ({ id: "course" }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("~/api/mutations/admin/useCreateQuizLesson", () => ({
  useCreateQuizLesson: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("~/api/mutations/admin/useUpdateQuizLesson", () => ({
  useUpdateQuizLesson: () => ({ mutateAsync: updateQuizLesson }),
}));
vi.mock("~/api/mutations/admin/useDeleteLesson", () => ({
  useDeleteLesson: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("~/api/queryClient", () => ({ queryClient: { invalidateQueries: vi.fn() } }));
vi.mock("~/context/LeaveModalContext", () => ({
  useLeaveModal: () => ({ isLeavingContent: false, setIsCurrectFormDirty: vi.fn() }),
}));

const chapterToEdit = { id: "chapter" } as Chapter;
const lesson: Lesson = {
  id: "lesson",
  title: "Europe",
  description: "",
  type: LessonType.QUIZ,
  displayOrder: 1,
  updatedAt: "2026-01-01",
  contentRevision: 3,
  questions: [],
};

describe("useQuizLessonForm", () => {
  it("saves against the revision whose values it shows", async () => {
    const { result, rerender } = renderHook(
      ({ lessonToEdit }: { lessonToEdit: Lesson }) =>
        useQuizLessonForm({
          chapterToEdit,
          lessonToEdit,
          setContentTypeToDisplay: vi.fn(),
          isAttemptsLimitEnabled: false,
          language: "en",
        }),
      { initialProps: { lessonToEdit: lesson } },
    );
    const save = () => act(() => result.current.onSubmit(result.current.form.getValues()));

    await save();
    expect(updateQuizLesson.mock.lastCall?.[0].data.expectedRevision).toBe(3);

    const newer = { ...lesson, title: "Europe, revised", contentRevision: 4 };
    rerender({ lessonToEdit: newer });
    await save();
    expect(updateQuizLesson.mock.lastCall?.[0].data).toMatchObject({
      title: "Europe, revised",
      expectedRevision: 4,
    });
  });
});
