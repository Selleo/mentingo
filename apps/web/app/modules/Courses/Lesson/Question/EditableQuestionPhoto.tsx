import { ALLOWED_LESSON_IMAGE_FILE_TYPES } from "@repo/shared";
import { ImagePlus, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useUploadFile } from "~/api/mutations/admin/useUploadFile";
import { cn } from "~/lib/utils";

import { LEARNING_HANDLES } from "../../../../../e2e/data/learning/handles";

import type { QuestionEditor } from "../QuizEditMode";
import type { DragEvent } from "react";

export const EDITABLE_QUESTION_PHOTO_TEST_ID = "quiz-editable-question-photo";

export function EditableQuestionPhoto({
  editing,
  onUploading,
}: {
  editing: QuestionEditor;
  onUploading: (id: string, pending: boolean) => void;
}) {
  const { t } = useTranslation();
  const { question, update, locked } = editing;
  const [preview, setPreview] = useState<string>();
  const src = preview ?? question.photoS3SingedUrl;
  const [isDragOver, setIsDragOver] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const { mutate: upload, isPending: uploading, isError } = useUploadFile();
  const inputRef = useRef<HTMLInputElement>(null);
  const id = question.sortableId;
  useEffect(() => () => onUploading(id, false), [id, onUploading]);

  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const showFile = (file: File | undefined) => {
    if (!file || locked || uploading) return;
    if (!ALLOWED_LESSON_IMAGE_FILE_TYPES.includes(file.type)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    // Keep the original instant preview so a late upload cannot move the
    // controls below this card while the author is adding another question.
    setPreview(URL.createObjectURL(file));
    onUploading(id, true);
    upload(
      { file, resource: "lesson" },
      {
        onSuccess: ({ fileUrl, fileKey }) =>
          update({ photoS3Key: fileKey, photoS3SingedUrl: fileUrl }),
        onSettled: () => {
          setPreview(undefined);
          onUploading(id, false);
        },
      },
    );
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    showFile(event.dataTransfer.files[0]);
  };

  return (
    <div
      data-testid={EDITABLE_QUESTION_PHOTO_TEST_ID}
      className="relative w-full max-w-[960px]"
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_LESSON_IMAGE_FILE_TYPES.join(",")}
        data-testid={LEARNING_HANDLES.QUIZ_PHOTO}
        disabled={locked || uploading}
        aria-label={t("studentLessonView.editMode.imageEditor.label")}
        className="sr-only"
        onChange={(event) => {
          showFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      {src ? (
        <button
          type="button"
          disabled={locked || uploading}
          onClick={() => inputRef.current?.click()}
          aria-label={t("studentLessonView.editMode.imageEditor.change")}
          className={cn(
            "group relative block w-full overflow-hidden rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]",
            isDragOver && "ring-2 ring-primary-300",
          )}
        >
          <img
            data-testid={LEARNING_HANDLES.QUIZ_PHOTO_PREVIEW}
            src={src}
            alt=""
            className="h-auto w-full"
          />
          <span className="absolute inset-0 grid place-items-center bg-black/40 text-mds-body-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
            {t("studentLessonView.editMode.imageEditor.change")}
          </span>
        </button>
      ) : (
        <button
          type="button"
          disabled={locked || uploading}
          onClick={() => inputRef.current?.click()}
          className={cn(
            "flex w-full flex-col items-center gap-mds-8 rounded-mds-field-sm border border-dashed border-primary-300 bg-mds-bg-page px-mds-24 py-mds-40 text-center text-mds-body-sm text-mds-text-muted transition-colors hover:bg-primary-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]",
            isDragOver && "border-primary-500 bg-primary-50",
          )}
        >
          <ImagePlus aria-hidden="true" className="size-6 text-primary-700" />
          {t("studentLessonView.editMode.imageEditor.dropHint")}
        </button>
      )}

      {uploading && (
        <div className="absolute inset-0 grid place-items-center rounded-lg bg-mds-bg-surface/80">
          <span className="flex items-center gap-mds-8 text-mds-body-sm font-semibold text-primary-700">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            {t("common.other.uploadingImage")}
          </span>
        </div>
      )}

      {(invalid || isError) && (
        <p role="alert" className="text-destructive">
          {t("uploadFile.toast.uploadFailed")}
        </p>
      )}
    </div>
  );
}
