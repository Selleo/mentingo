import {
  AlignLeft,
  ArrowLeftRight,
  CircleDot,
  Image,
  Link2,
  ListChecks,
  MessageSquare,
  Plus,
  Puzzle,
  SlidersHorizontal,
  TextCursorInput,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { cn } from "~/lib/utils";
import { QuestionType } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { BLOCK_MENU_ICON_CLASS_NAME, BLOCK_MENU_ITEM_CLASS_NAME } from "./LessonBlockToolbar";

import type { LucideIcon } from "lucide-react";

type QuestionTypeChoice = {
  type: QuestionType;
  labelKey: string;
  icon: LucideIcon;
};

// The course editor's question types, in two columns like the "Add block" menu: questions with
// answers to choose from on the left, questions answered by writing, filling or rating on the right.
const CHOICE_QUESTION_TYPES: QuestionTypeChoice[] = [
  { type: QuestionType.SINGLE_CHOICE, labelKey: "singleChoice", icon: CircleDot },
  { type: QuestionType.MULTIPLE_CHOICE, labelKey: "multipleChoice", icon: ListChecks },
  { type: QuestionType.TRUE_OR_FALSE, labelKey: "trueOrFalse", icon: ArrowLeftRight },
  { type: QuestionType.PHOTO_QUESTION_SINGLE_CHOICE, labelKey: "photoQuestion", icon: Image },
  { type: QuestionType.PHOTO_QUESTION_MULTIPLE_CHOICE, labelKey: "photoQuestion", icon: Image },
  { type: QuestionType.MATCHING, labelKey: "matching", icon: Link2 },
];

const OPEN_QUESTION_TYPES: QuestionTypeChoice[] = [
  { type: QuestionType.BRIEF_RESPONSE, labelKey: "briefResponse", icon: MessageSquare },
  { type: QuestionType.DETAILED_RESPONSE, labelKey: "detailedResponse", icon: AlignLeft },
  { type: QuestionType.FILL_IN_THE_BLANKS_DND, labelKey: "fillInTheBlanks", icon: Puzzle },
  {
    type: QuestionType.FILL_IN_THE_BLANKS_TEXT,
    labelKey: "fillInTheBlanksText",
    icon: TextCursorInput,
  },
  { type: QuestionType.SCALE_1_5, labelKey: "scale_1_5", icon: SlidersHorizontal },
];

type QuizQuestionInserterProps = {
  onAdd: (type: QuestionType) => void;
  /** An empty quiz has nothing to hover between: the button shows, with its label, from the start. */
  isAlwaysShown?: boolean;
};

// A gap between quiz questions in edit mode: hovering it shows a dashed line with a plus, like the
// "Add block" line in a lesson's text. The plus opens the question types.
export function QuizQuestionInserter({ onAdd, isAlwaysShown = false }: QuizQuestionInserterProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);

  const renderChoice = ({ type, labelKey, icon: TypeIcon }: QuestionTypeChoice) => (
    <DropdownMenuItem
      key={type}
      data-testid={LEARNING_HANDLES.quizQuestionOption(type)}
      onSelect={() => onAdd(type)}
      className={BLOCK_MENU_ITEM_CLASS_NAME}
    >
      {/* Lucide icons, as in the "Add block" menu, so every line has the same weight. */}
      <TypeIcon aria-hidden="true" className={BLOCK_MENU_ICON_CLASS_NAME} />
      {t(`adminCourseView.curriculum.lesson.other.${labelKey}`)}
      {type === QuestionType.PHOTO_QUESTION_SINGLE_CHOICE &&
        ` · ${t("adminCourseView.curriculum.lesson.other.singleChoice")}`}
      {type === QuestionType.PHOTO_QUESTION_MULTIPLE_CHOICE &&
        ` · ${t("adminCourseView.curriculum.lesson.other.multipleChoice")}`}
    </DropdownMenuItem>
  );

  return (
    <div
      data-testid={LEARNING_HANDLES.QUIZ_INSERT}
      className="group/gap relative -my-mds-12 flex h-mds-40 items-center justify-center"
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-x-0 border-t border-dashed border-primary-300 opacity-0 transition-opacity group-hover/gap:opacity-100",
          (isOpen || isAlwaysShown) && "opacity-100",
        )}
      />
      <DropdownMenu modal={false} open={isOpen} onOpenChange={setIsOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-testid={LEARNING_HANDLES.QUIZ_ADD_QUESTION}
            aria-label={t("adminCourseView.curriculum.lesson.button.addQuestion")}
            className={cn(
              "group relative flex h-7 min-w-7 items-center justify-center gap-mds-4 rounded-full border border-brand bg-background px-mds-8 text-brand opacity-0 shadow-lg transition-all hover:px-mds-12 focus-visible:px-mds-12 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] group-hover/gap:opacity-100 data-[state=open]:px-mds-12",
              (isOpen || isAlwaysShown) && "px-mds-12 opacity-100",
            )}
          >
            <Plus aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={3} />
            <span
              className={cn(
                "hidden whitespace-nowrap text-[0.75rem] font-semibold group-hover:inline group-focus-visible:inline group-data-[state=open]:inline",
                isAlwaysShown && "inline",
              )}
            >
              {t("adminCourseView.curriculum.lesson.button.addQuestion")}
            </span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="center"
          sideOffset={8}
          onCloseAutoFocus={(event) => {
            // The menu exit animation can finish after the author has already
            // placed the caret in the new question. Keep typing in that field.
            const active = document.activeElement;
            if (active instanceof HTMLElement && active.isContentEditable) event.preventDefault();
          }}
          className="grid max-h-[var(--radix-dropdown-menu-content-available-height)] w-[30rem] max-w-[calc(100vw-var(--mds-space-32))] grid-cols-1 overflow-y-auto sm:grid-cols-2 gap-mds-8 rounded-2xl border-mds-border bg-mds-bg-surface p-mds-8 shadow-xl"
        >
          <div className="flex flex-col gap-y-mds-4">{CHOICE_QUESTION_TYPES.map(renderChoice)}</div>
          <div className="flex flex-col gap-y-mds-4 border-l border-mds-border pl-mds-8">
            {OPEN_QUESTION_TYPES.map(renderChoice)}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
