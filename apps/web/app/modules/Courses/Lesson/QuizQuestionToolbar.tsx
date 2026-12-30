import { ArrowDown, ArrowUp, Sparkles, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import type { ReactNode } from "react";

// Same look as the lesson block toolbar.
const TOOLBAR_BUTTON_CLASS_NAME =
  "grid size-8 shrink-0 place-items-center rounded-mds-field-sm text-mds-text-secondary transition-colors hover:bg-primary-100 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] disabled:pointer-events-none disabled:opacity-40";

type ToolbarButtonProps = {
  testId?: string;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
};

const ToolbarButton = ({
  label,
  onClick,
  disabled,
  className,
  children,
  testId,
}: ToolbarButtonProps) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        data-testid={testId}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={cn(TOOLBAR_BUTTON_CLASS_NAME, className)}
      >
        {children}
      </button>
    </TooltipTrigger>
    <TooltipContent variant="black">{label}</TooltipContent>
  </Tooltip>
);

const ToolbarDivider = () => (
  <span aria-hidden="true" className="mx-mds-4 h-5 w-px bg-mds-border" />
);

type QuizQuestionToolbarProps = {
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: "up" | "down") => void;
  onAiClick?: () => void;
  onDelete: () => void;
};

/** Authoring actions for the current question. */
export function QuizQuestionToolbar({
  canMoveUp,
  canMoveDown,
  onMove,
  onAiClick,
  onDelete,
}: QuizQuestionToolbarProps) {
  const { t } = useTranslation();

  return (
    <TooltipProvider delayDuration={300}>
      <div
        role="toolbar"
        aria-label={t("studentLessonView.editMode.questionActions.label")}
        data-testid={LEARNING_HANDLES.QUIZ_TOOLBAR}
        className="flex items-center bg-mds-bg-surface"
      >
        <ToolbarButton
          testId={LEARNING_HANDLES.QUIZ_QUESTION_MOVE_UP}
          label={t("studentLessonView.editMode.blockActions.moveUp")}
          disabled={!canMoveUp}
          onClick={() => onMove("up")}
        >
          <ArrowUp aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          testId={LEARNING_HANDLES.QUIZ_QUESTION_MOVE_DOWN}
          label={t("studentLessonView.editMode.blockActions.moveDown")}
          disabled={!canMoveDown}
          onClick={() => onMove("down")}
        >
          <ArrowDown aria-hidden="true" className="size-4" />
        </ToolbarButton>
        <ToolbarDivider />
        {onAiClick && (
          <ToolbarButton
            label={t("studentLessonView.editMode.blockActions.ai")}
            className="text-primary-700"
            onClick={onAiClick}
          >
            <Sparkles aria-hidden="true" className="size-4" />
          </ToolbarButton>
        )}
        <ToolbarButton
          testId={LEARNING_HANDLES.QUIZ_QUESTION_DELETE}
          label={t("studentLessonView.editMode.questionActions.delete")}
          onClick={onDelete}
          className="hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </ToolbarButton>
      </div>
    </TooltipProvider>
  );
}
