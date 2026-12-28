import { ImagePlus, LoaderCircle, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import placeholderImage from "~/assets/placeholders/card-placeholder.jpg";
import { cn } from "~/lib/utils";

import { MOCK_WRITING_TIME } from "../lessonAiMock";
import { LessonNoteCommentPopover } from "../LessonNoteCommentPopover";

import type { DragEvent } from "react";

export const EDITABLE_QUESTION_PHOTO_TEST_ID = "quiz-editable-question-photo";

// Quiz edit mode mock: the picture of a photo question. Drop an image or click to pick one; it shows
// at once and is not uploaded. The AI button takes a description and "creates" an image, which in
// the mock is a placeholder picture.
export function EditableQuestionPhoto({ initialSrc }: { initialSrc?: string | null }) {
  const { t } = useTranslation();
  const [src, setSrc] = useState(initialSrc ?? null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const generatingTimer = useRef<number>();
  const objectUrl = useRef<string | null>(null);

  useEffect(
    () => () => {
      window.clearTimeout(generatingTimer.current);
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  const showFile = (file: File | undefined) => {
    if (!file?.type.startsWith("image/")) return;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = URL.createObjectURL(file);
    setSrc(objectUrl.current);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    showFile(event.dataTransfer.files[0]);
  };

  const generateImage = () => {
    setIsAiOpen(false);
    setIsGenerating(true);
    generatingTimer.current = window.setTimeout(() => {
      setSrc(placeholderImage);
      setIsGenerating(false);
    }, MOCK_WRITING_TIME);
  };

  return (
    <div
      ref={containerRef}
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
        accept="image/*"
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
          onClick={() => inputRef.current?.click()}
          aria-label={t("studentLessonView.editMode.imageEditor.change")}
          className={cn(
            "group relative block w-full overflow-hidden rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]",
            isDragOver && "ring-2 ring-primary-300",
          )}
        >
          <img src={src} alt="" className="h-auto w-full" />
          <span className="absolute inset-0 grid place-items-center bg-black/40 text-mds-body-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
            {t("studentLessonView.editMode.imageEditor.change")}
          </span>
        </button>
      ) : (
        <button
          type="button"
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

      {isGenerating && (
        <div className="absolute inset-0 grid place-items-center rounded-lg bg-mds-bg-surface/80">
          <span className="flex items-center gap-mds-8 text-mds-body-sm font-semibold text-primary-700">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            {t("studentLessonView.editMode.imageEditor.generating")}
          </span>
        </div>
      )}

      <button
        type="button"
        aria-label={t("studentLessonView.editMode.imageEditor.ai")}
        title={t("studentLessonView.editMode.imageEditor.ai")}
        onClick={() => setIsAiOpen(true)}
        disabled={isGenerating}
        className="absolute right-mds-8 top-mds-8 grid size-8 place-items-center rounded-full border border-mds-border bg-mds-bg-surface text-primary-700 shadow-md transition-colors hover:bg-primary-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] disabled:opacity-40"
      >
        <Sparkles aria-hidden="true" className="size-4" />
      </button>

      {isAiOpen && containerRef.current && (
        <LessonNoteCommentPopover
          top={0}
          left={containerRef.current.clientWidth - 160}
          containerWidth={containerRef.current.clientWidth}
          placeholder={t("studentLessonView.editMode.imageEditor.aiPlaceholder")}
          onClose={() => setIsAiOpen(false)}
          onSubmit={generateImage}
        />
      )}
    </div>
  );
}
