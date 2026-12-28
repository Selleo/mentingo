import { useNavigate, useSearchParams } from "@remix-run/react";
import { LESSON_TYPES } from "@repo/shared";
import { Archive, CircleHelp, Code, FileText, Sparkles, Users } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";
import { LessonTypeIcon } from "~/modules/Courses/CourseView/LessonTypeIcon";
import { getLessonTypeTranslationKey } from "~/modules/Courses/CourseView/lessonTypes";
import { lessonPrototypeEnabled } from "~/modules/Courses/Lesson/lessonPrototype";

import { LESSON_PROTOTYPE_HANDLES } from "../../../../e2e/data/learning/handles";

import {
  DRAFT_LESSON_CHAPTER_PARAM,
  DRAFT_LESSON_TYPE_PARAM,
  getDraftLessonUrl,
  isLessonType,
} from "./draftLessonUrl";

import type { LessonTypes } from "@repo/shared";
import type { LucideIcon } from "lucide-react";

const LESSON_TYPE_ORDER: LessonTypes[] = [
  LESSON_TYPES.CONTENT,
  LESSON_TYPES.QUIZ,
  LESSON_TYPES.AI_MENTOR,
  LESSON_TYPES.EMBED,
  LESSON_TYPES.SCORM,
  LESSON_TYPES.LIVE_TRAINING,
];

// One icon set, so every line in the row has the same weight (the lesson type icons elsewhere mix
// custom SVGs and lucide).
export const LESSON_TYPE_ICONS: Record<LessonTypes, LucideIcon> = {
  [LESSON_TYPES.CONTENT]: FileText,
  [LESSON_TYPES.QUIZ]: CircleHelp,
  [LESSON_TYPES.AI_MENTOR]: Sparkles,
  [LESSON_TYPES.EMBED]: Code,
  [LESSON_TYPES.SCORM]: Archive,
  [LESSON_TYPES.LIVE_TRAINING]: Users,
};

type ChapterLessonInserterProps = {
  courseSlug: string;
  chapterId: string;
  /** Any lesson of the course: its page hosts the draft. Without one the chips are off. */
  routeLessonId: string | undefined;
  /** The lesson table of contents is a list; the course page lays lessons out in plain blocks. */
  itemAs?: "li" | "div";
  /** Smaller chips for the narrow table of contents beside a lesson. */
  isCompact?: boolean;
};

// Edit mode, at the end of a chapter: one chip per lesson type the system has. A chip opens an
// empty lesson of that type for editing on the lesson page; it is a mock and is not saved. While
// that draft is open, the chapter lists it as the current lesson.
export function ChapterLessonInserter({
  courseSlug,
  chapterId,
  routeLessonId,
  itemAs: Item = "li",
  isCompact = false,
}: ChapterLessonInserterProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const draftType = searchParams.get(DRAFT_LESSON_TYPE_PARAM);
  const draftInThisChapter =
    searchParams.get(DRAFT_LESSON_CHAPTER_PARAM) === chapterId && isLessonType(draftType)
      ? draftType
      : null;

  const openDraft = (type: LessonTypes) => {
    if (!routeLessonId) return;
    navigate(getDraftLessonUrl({ courseSlug, routeLessonId, chapterId, type }), {
      state: { chapterId },
    });
  };

  if (!lessonPrototypeEnabled) return null;

  return (
    <>
      {draftInThisChapter && (
        <Item
          aria-current="page"
          className="flex items-start gap-mds-12 rounded-mds-field bg-mds-bg-surface p-mds-8 text-mds-body-sm font-semibold leading-[1.4] text-mds-text shadow-sm"
        >
          <span
            role="img"
            aria-label={t(getLessonTypeTranslationKey(draftInThisChapter))}
            className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-contrast"
          >
            {/* The same icon as the other lessons of the list. */}
            <LessonTypeIcon type={draftInThisChapter} className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1 py-[2px]">
            {t("studentLessonView.editMode.addLesson.newLesson")}
          </span>
        </Item>
      )}
      <Item
        data-testid={LESSON_PROTOTYPE_HANDLES.ADD_LESSON}
        className={cn(
          "mt-mds-4 flex flex-wrap items-center border-t border-dashed border-mds-border px-mds-8",
          isCompact ? "gap-mds-4 pt-mds-8" : "gap-mds-8 pt-mds-12",
        )}
      >
        <span
          className={cn(
            "text-mds-text-muted",
            isCompact ? "mr-mds-4 text-[0.75rem]" : "text-mds-button-sm",
          )}
        >
          {t("studentLessonView.editMode.addLesson.label")}
        </span>
        {LESSON_TYPE_ORDER.map((type) => {
          const TypeIcon = LESSON_TYPE_ICONS[type];
          return (
            <button
              key={type}
              type="button"
              disabled={!routeLessonId}
              onClick={() => openDraft(type)}
              className={cn(
                "flex items-center rounded-mds-field-sm border border-mds-border bg-mds-bg-surface font-semibold text-mds-text transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] disabled:opacity-40",
                isCompact
                  ? "h-6 gap-mds-4 px-mds-8 text-[0.75rem]"
                  : "h-8 gap-mds-8 px-mds-12 text-mds-body-sm",
                draftInThisChapter === type && "border-primary-300 bg-primary-50 text-primary-700",
              )}
            >
              <TypeIcon aria-hidden="true" className={isCompact ? "size-3" : "size-4"} />
              {t(getLessonTypeTranslationKey(type))}
            </button>
          );
        })}
      </Item>
    </>
  );
}
