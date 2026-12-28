import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { QuestionType } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";

import { LEARNING_HANDLES } from "../../../../../e2e/data/learning/handles";

import { EditableQuestionPhoto } from "./EditableQuestionPhoto";

const { upload } = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock("~/api/mutations/admin/useUploadFile", () => ({
  useUploadFile: () => ({ mutate: upload, isPending: false, isError: false }),
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

function startReplacement() {
  const localUrl = "blob:test/photo";
  const revoke = vi.fn();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = () => localUrl;
      static revokeObjectURL = revoke;
    },
  );
  const update = vi.fn();
  const onUploading = vi.fn();
  const question = {
    sortableId: crypto.randomUUID(),
    type: QuestionType.PHOTO_QUESTION_MULTIPLE_CHOICE,
    title: "What do you see?",
    displayOrder: 1,
    photoS3Key: "photos/original",
    photoS3SingedUrl: "https://example.test/original",
  };
  const rendered = render(
    <EditableQuestionPhoto
      editing={{ question, locked: false, update }}
      onUploading={onUploading}
    />,
  );
  const file = new File(["photo"], "next.png", { type: "image/png" });
  fireEvent.change(screen.getByTestId(LEARNING_HANDLES.QUIZ_PHOTO), { target: { files: [file] } });
  const preview = screen.getByTestId(LEARNING_HANDLES.QUIZ_PHOTO_PREVIEW);
  expect(preview).toHaveAttribute("src", localUrl);
  expect(update).not.toHaveBeenCalled();
  expect(onUploading).toHaveBeenLastCalledWith(question.sortableId, true);
  expect(upload).toHaveBeenCalledWith({ file, resource: "lesson" }, expect.any(Object));
  return {
    ...rendered,
    callbacks: upload.mock.calls[0][1],
    question,
    update,
    onUploading,
    preview,
    revoke,
    localUrl,
  };
}

describe("EditableQuestionPhoto", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("only sends the uploaded key and URL to the quiz form", () => {
    const { callbacks, question, update, onUploading, revoke, localUrl } = startReplacement();
    const fileKey = "photos/next";
    const fileUrl = "https://example.test/next";
    act(() => {
      callbacks.onSuccess({ fileKey, fileUrl });
      callbacks.onSettled();
    });
    expect(update).toHaveBeenCalledExactlyOnceWith({
      photoS3Key: fileKey,
      photoS3SingedUrl: fileUrl,
    });
    expect(onUploading).toHaveBeenLastCalledWith(question.sortableId, false);
    expect(revoke).toHaveBeenCalledWith(localUrl);
  });

  it("restores the saved image if the upload fails", () => {
    const { callbacks, question, update, onUploading, preview, revoke, localUrl } =
      startReplacement();
    act(() => callbacks.onSettled());
    expect(preview).toHaveAttribute("src", question.photoS3SingedUrl);
    expect(update).not.toHaveBeenCalled();
    expect(onUploading).toHaveBeenLastCalledWith(question.sortableId, false);
    expect(revoke).toHaveBeenCalledWith(localUrl);
  });

  it("releases the preview when a pending question is removed", () => {
    const { unmount, question, onUploading, revoke, localUrl } = startReplacement();
    unmount();
    expect(revoke).toHaveBeenCalledWith(localUrl);
    expect(onUploading).toHaveBeenLastCalledWith(question.sortableId, false);
  });
});
