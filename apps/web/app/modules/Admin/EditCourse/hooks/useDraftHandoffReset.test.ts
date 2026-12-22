import { act, renderHook } from "@testing-library/react";
import { useForm } from "react-hook-form";

import { openCourseEditor, rememberDraftIds } from "~/api/utils/courseDraftHandoff";

import { useDraftHandoffReset } from "./useDraftHandoffReset";

const COURSE_ID = "2b0e8a4e-5f43-4d0c-9f1e-6c1d1b7a0f10";
const PUBLISHED_LESSON_ID = "0f6c1e4b-1c7a-4c59-9d43-2f1a8f6b3e21";
const DRAFT_LESSON_ID = "7d2b9c35-8e61-4f0a-b7d4-5c3e2a1f9b08";
const PUBLISHED_QUESTION_ID = "5a4e3d2c-1b0a-4f9e-8d7c-6b5a4e3d2c1b";
const DRAFT_QUESTION_ID = "9e8d7c6b-5a4f-4e3d-9c2b-1a0f9e8d7c6b";
const OTHER_LESSON_ID = "3c2b1a0f-9e8d-4c7b-8a6f-5e4d3c2b1a0f";

type QuizFormValues = { title: string; questions: { id: string; title: string }[] };

const savedQuiz = (questionId: string): QuizFormValues => ({
  title: "Safety quiz",
  questions: [{ id: questionId, title: "Which exit?" }],
});

const renderQuizForm = () =>
  renderHook(
    ({ lessonId }: { lessonId: string }) => {
      const form = useForm<QuizFormValues>({ defaultValues: savedQuiz(PUBLISHED_QUESTION_ID) });
      const reset = useDraftHandoffReset(form, lessonId);

      return { form, reset };
    },
    { initialProps: { lessonId: PUBLISHED_LESSON_ID } },
  );

describe("useDraftHandoffReset", () => {
  let closeCourseEditor: () => void;

  beforeEach(() => {
    closeCourseEditor = openCourseEditor(COURSE_ID);
    rememberDraftIds(COURSE_ID, [
      { publishedId: PUBLISHED_LESSON_ID, draftId: DRAFT_LESSON_ID },
      { publishedId: PUBLISHED_QUESTION_ID, draftId: DRAFT_QUESTION_ID },
    ]);
  });

  afterEach(() => closeCourseEditor());

  it("keeps unsaved edits pointed at the draft when the editor moves onto the draft", () => {
    const { result, rerender } = renderQuizForm();
    act(() => result.current.form.setValue("questions.0.title", "Which exit is closest?"));

    rerender({ lessonId: DRAFT_LESSON_ID });
    act(() => result.current.reset(savedQuiz(DRAFT_QUESTION_ID)));

    expect(result.current.form.getValues()).toEqual({
      title: "Safety quiz",
      questions: [{ id: DRAFT_QUESTION_ID, title: "Which exit is closest?" }],
    });
    expect(result.current.form.formState.defaultValues).toEqual(savedQuiz(DRAFT_QUESTION_ID));
  });

  it("shows the draft's values when nothing was edited", () => {
    const { result, rerender } = renderQuizForm();

    rerender({ lessonId: DRAFT_LESSON_ID });
    act(() => result.current.reset(savedQuiz(DRAFT_QUESTION_ID)));

    expect(result.current.form.getValues()).toEqual(savedQuiz(DRAFT_QUESTION_ID));
  });

  it("drops unsaved edits when the editor opens another lesson", () => {
    const { result, rerender } = renderQuizForm();
    act(() => result.current.form.setValue("title", "Edited title"));

    rerender({ lessonId: OTHER_LESSON_ID });
    act(() => result.current.reset(savedQuiz(PUBLISHED_QUESTION_ID)));

    expect(result.current.form.getValues()).toEqual(savedQuiz(PUBLISHED_QUESTION_ID));
  });
});
