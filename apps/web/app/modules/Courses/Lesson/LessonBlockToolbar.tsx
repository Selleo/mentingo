import { ArrowDown, ArrowUp, Check, ChevronDown, Pencil, Sparkles, Trash2 } from "lucide-react";
import { forwardRef } from "react";
import { useTranslation } from "react-i18next";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { lessonPrototypeEnabled } from "~/modules/Courses/Lesson/lessonPrototype";

import { LEARNING_HANDLES, LESSON_PROTOTYPE_HANDLES } from "../../../../e2e/data/learning/handles";

import { LIST_BLOCK_TYPES, SWITCHABLE_BLOCK_TYPES, TEXT_BLOCK_TYPES } from "./lessonBlocks";

import type { BlockMoveDirection, SwitchableBlockType } from "./lessonBlocks";
import type { ReactNode } from "react";

export const LESSON_BLOCK_TOOLBAR_TEST_ID = "lesson-block-toolbar";

export const BLOCK_MENU_ITEM_CLASS_NAME =
  "group flex cursor-pointer items-center gap-mds-8 rounded-mds-field px-mds-12 py-mds-8 text-mds-body-sm text-mds-text outline-none data-[highlighted]:bg-primary-100 data-[highlighted]:text-primary-700";

export const BLOCK_MENU_ICON_CLASS_NAME =
  "size-4 shrink-0 text-mds-text-muted group-data-[highlighted]:text-current";

const TOOLBAR_BUTTON_CLASS_NAME =
  "grid size-8 shrink-0 place-items-center rounded-mds-field-sm text-mds-text-secondary transition-colors hover:bg-primary-100 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] disabled:pointer-events-none disabled:opacity-40";

type ToolbarButtonProps = {
  testId?: string;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
};

const ToolbarButton = ({
  testId,
  label,
  onClick,
  disabled,
  className,
  children,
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

type LessonBlockToolbarProps = {
  /** The block's type when it can be switched (text and lists); null for media blocks. */
  blockType: SwitchableBlockType | null;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onTypeChange: (blockType: SwitchableBlockType) => void;
  onMove: (direction: BlockMoveDirection) => void;
  onDelete: () => void;
  onAiClick: () => void;
  onTypeMenuOpenChange: (open: boolean) => void;
};

/** Floating actions for the lesson block under the pointer: type, order, AI and delete. */
export const LessonBlockToolbar = forwardRef<HTMLDivElement, LessonBlockToolbarProps>(
  (
    {
      blockType,
      canMoveUp,
      canMoveDown,
      onTypeChange,
      onMove,
      onDelete,
      onAiClick,
      onTypeMenuOpenChange,
    },
    ref,
  ) => {
    const { t } = useTranslation();
    const currentType = SWITCHABLE_BLOCK_TYPES.find(({ value }) => value === blockType);

    return (
      <TooltipProvider delayDuration={300}>
        <div
          ref={ref}
          role="toolbar"
          aria-label={t("studentLessonView.editMode.blockActions.label")}
          data-testid={LESSON_BLOCK_TOOLBAR_TEST_ID}
          className="pointer-events-auto flex items-center rounded-mds-field border border-mds-border bg-mds-bg-surface p-mds-4 shadow-lg"
        >
          {currentType && (
            <>
              <DropdownMenu onOpenChange={onTypeMenuOpenChange}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("studentLessonView.editMode.blockActions.changeType")}
                    className="flex h-8 items-center gap-mds-4 rounded-mds-field-sm px-mds-8 text-mds-text-secondary transition-colors hover:bg-primary-100 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] data-[state=open]:bg-primary-100 data-[state=open]:text-primary-700"
                  >
                    <currentType.icon aria-hidden="true" className="size-4 shrink-0" />
                    <span className="hidden whitespace-nowrap text-mds-body-sm font-semibold sm:inline">
                      {t(currentType.labelKey)}
                    </span>
                    <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  sideOffset={8}
                  collisionPadding={8}
                  className="flex max-h-[var(--radix-dropdown-menu-content-available-height)] w-64 max-w-[calc(100vw-var(--mds-space-32))] flex-col gap-y-mds-4 overflow-y-auto rounded-mds-card border-mds-border bg-mds-bg-surface p-mds-8 shadow-xl"
                >
                  {TEXT_BLOCK_TYPES.map(({ value, icon: BlockIcon, labelKey }) => (
                    <DropdownMenuItem
                      key={value}
                      className={BLOCK_MENU_ITEM_CLASS_NAME}
                      onSelect={() => onTypeChange(value)}
                    >
                      <BlockIcon aria-hidden="true" className={BLOCK_MENU_ICON_CLASS_NAME} />
                      <span className="flex-1">{t(labelKey)}</span>
                      {value === blockType && (
                        <Check aria-hidden="true" className="size-4 shrink-0 text-primary-700" />
                      )}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator className="my-mds-4 bg-mds-border" />
                  {LIST_BLOCK_TYPES.map(({ value, icon: BlockIcon, labelKey }) => (
                    <DropdownMenuItem
                      key={value}
                      className={BLOCK_MENU_ITEM_CLASS_NAME}
                      onSelect={() => onTypeChange(value)}
                    >
                      <BlockIcon aria-hidden="true" className={BLOCK_MENU_ICON_CLASS_NAME} />
                      <span className="flex-1">{t(labelKey)}</span>
                      {value === blockType && (
                        <Check aria-hidden="true" className="size-4 shrink-0 text-primary-700" />
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <ToolbarDivider />
            </>
          )}
          <ToolbarButton
            testId={LEARNING_HANDLES.INLINE_BLOCK_MOVE_UP}
            label={t("studentLessonView.editMode.blockActions.moveUp")}
            disabled={!canMoveUp}
            onClick={() => onMove("up")}
          >
            <ArrowUp aria-hidden="true" className="size-4" />
          </ToolbarButton>
          <ToolbarButton
            label={t("studentLessonView.editMode.blockActions.moveDown")}
            disabled={!canMoveDown}
            onClick={() => onMove("down")}
          >
            <ArrowDown aria-hidden="true" className="size-4" />
          </ToolbarButton>
          <ToolbarDivider />
          {/* AI opens a mock dialog for text blocks; editing media (image, video, file) is still to be built. */}
          {lessonPrototypeEnabled &&
            (currentType ? (
              <ToolbarButton
                testId={LESSON_PROTOTYPE_HANDLES.BLOCK_AI}
                label={t("studentLessonView.editMode.blockActions.ai")}
                className="text-primary-700"
                onClick={onAiClick}
              >
                <Sparkles aria-hidden="true" className="size-4" />
              </ToolbarButton>
            ) : (
              <ToolbarButton
                testId={LESSON_PROTOTYPE_HANDLES.MEDIA_EDIT}
                label={t("studentLessonView.editMode.blockActions.edit")}
              >
                <Pencil aria-hidden="true" className="size-4" />
              </ToolbarButton>
            ))}
          <ToolbarButton
            label={t("studentLessonView.editMode.blockActions.delete")}
            onClick={onDelete}
            className="hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </ToolbarButton>
        </div>
      </TooltipProvider>
    );
  },
);

LessonBlockToolbar.displayName = "LessonBlockToolbar";
