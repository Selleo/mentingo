import { useTranslation } from "react-i18next";

import type { ReactNode } from "react";

type LessonChapterHeaderProps = {
  chapterNumber?: number;
  chapterTitle?: string;
  actions?: ReactNode;
};

/** "Chapter N: title" row above the lesson, with optional actions on the right. */
export function LessonChapterHeader({
  chapterNumber,
  chapterTitle,
  actions,
}: LessonChapterHeaderProps) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 sm:p-6 sm:px-10 3xl:px-8">
      <p className="h6 text-neutral-950">
        <span className="text-neutral-800">
          {t("studentLessonView.other.chapter")} {chapterNumber}:
        </span>{" "}
        {chapterTitle}
      </p>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
