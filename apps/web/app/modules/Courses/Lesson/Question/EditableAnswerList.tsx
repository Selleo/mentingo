import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowRight, GripVertical, MessageSquareText, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { Checkbox } from "~/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "~/components/ui/radio-group";
import {
  getSegmentedControlItemClassName,
  segmentedControlClassName,
} from "~/components/ui/segmented-control";
import { cn } from "~/lib/utils";
import {
  QuestionType,
  type Question,
  type QuestionOption,
} from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";
import { InlineEditableText, type QuestionEditor } from "~/modules/Courses/Lesson/QuizEditMode";

import { LEARNING_HANDLES } from "../../../../../e2e/data/learning/handles";
import { makeAnswer } from "../quizAuthoring";

import type { DragEndEvent } from "@dnd-kit/core";

export const EDITABLE_ANSWER_LIST_TEST_ID = "quiz-editable-answer-list";

type AnswerKind = "single" | "multiple" | "trueOrFalse" | "matching";

export const getAnswerKind = (type: Question["type"]): AnswerKind | null =>
  match(type)
    .with(
      QuestionType.SINGLE_CHOICE,
      QuestionType.PHOTO_QUESTION_SINGLE_CHOICE,
      () => "single" as const,
    )
    .with(
      QuestionType.MULTIPLE_CHOICE,
      QuestionType.PHOTO_QUESTION_MULTIPLE_CHOICE,
      () => "multiple" as const,
    )
    .with(QuestionType.TRUE_OR_FALSE, () => "trueOrFalse" as const)
    .with(QuestionType.MATCHING, () => "matching" as const)
    .otherwise(() => null);

const ICON_BUTTON_CLASS_NAME =
  "grid size-8 shrink-0 place-items-center rounded-mds-field-sm text-mds-text-muted transition-colors hover:bg-primary-100 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]";

type EditableAnswerListProps = {
  editing: QuestionEditor;
  kind: AnswerKind;
};

export function EditableAnswerList({ editing, kind }: EditableAnswerListProps) {
  const { t } = useTranslation();
  const { locked, question, update } = editing;
  const answers = question.options ?? [];
  const setAnswers = (next: QuestionOption[]) =>
    update({ options: next.map((option, index) => ({ ...option, displayOrder: index + 1 })) });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (locked || !over || active.id === over.id) return;
    const from = answers.findIndex(({ sortableId }) => sortableId === active.id);
    const to = answers.findIndex(({ sortableId }) => sortableId === over.id);
    if (from >= 0 && to >= 0) setAnswers(arrayMove(answers, from, to));
  };

  const updateAnswer = (answerId: string, change: Partial<QuestionOption>) =>
    setAnswers(
      answers.map((answer) => {
        if (answer.sortableId === answerId) return { ...answer, ...change };
        // Only a single-choice radio group clears its other correct marks.
        if (kind === "single" && change.isCorrect) return { ...answer, isCorrect: false };
        return answer;
      }),
    );

  const addAnswer = () =>
    setAnswers([...answers, makeAnswer(answers.length + 1, "", kind === "matching")]);

  return (
    <div data-testid={EDITABLE_ANSWER_LIST_TEST_ID} className="flex flex-col">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext
          items={answers.map(({ sortableId }) => sortableId)}
          strategy={verticalListSortingStrategy}
        >
          {/* Single choice has one correct answer, so its marks are radios in one group. */}
          <RadioGroup
            asChild
            value={answers.find(({ isCorrect }) => isCorrect)?.sortableId ?? ""}
            onValueChange={(answerId) => updateAnswer(answerId, { isCorrect: true })}
            disabled={locked || kind !== "single"}
            className="flex flex-col gap-mds-4"
          >
            <ul>
              {answers.map((answer) => (
                <EditableAnswerRow
                  key={answer.sortableId}
                  answer={answer}
                  kind={kind}
                  locked={locked}
                  onChange={(change) => updateAnswer(answer.sortableId, change)}
                  onDelete={() =>
                    setAnswers(answers.filter(({ sortableId }) => sortableId !== answer.sortableId))
                  }
                />
              ))}
            </ul>
          </RadioGroup>
        </SortableContext>
      </DndContext>
      {/* The plus sits in the grip column and the label where the answers' text starts. */}
      <button
        type="button"
        data-testid={LEARNING_HANDLES.QUIZ_ANSWER_ADD}
        hidden={locked}
        disabled={locked}
        onClick={addAnswer}
        className="group/add flex w-fit items-center gap-mds-4 rounded-mds-field-sm text-mds-button-sm font-semibold text-primary-700 transition-colors hover:text-primary-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-mds-field-sm transition-colors group-hover/add:bg-primary-100">
          <Plus aria-hidden="true" className="size-3.5" />
        </span>
        {t("studentLessonView.editMode.answerEditor.add")}
      </button>
    </div>
  );
}

type EditableAnswerRowProps = {
  answer: QuestionOption;
  kind: AnswerKind;
  locked: boolean;
  onChange: (change: Partial<QuestionOption>) => void;
  onDelete: () => void;
};

function EditableAnswerRow({ answer, kind, onChange, locked, onDelete }: EditableAnswerRowProps) {
  const [isFeedbackOpen, setFeedbackOpen] = useState(Boolean(answer.feedback));
  const onCorrectChange = (isCorrect: boolean) => {
    if (!locked) onChange({ isCorrect });
  };
  const { t } = useTranslation();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: answer.sortableId, disabled: locked });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex flex-col gap-mds-4 rounded-mds-field bg-mds-bg-surface py-mds-4",
        isDragging && "relative z-10 shadow-lg",
      )}
    >
      <div className="flex flex-wrap items-center gap-mds-8 sm:flex-nowrap">
        <button
          type="button"
          disabled={locked}
          ref={setActivatorNodeRef}
          aria-label={t("studentLessonView.editMode.answerEditor.drag")}
          className={cn(ICON_BUTTON_CLASS_NAME, "cursor-grab active:cursor-grabbing")}
          {...attributes}
          {...listeners}
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
        {/* Keeps the text's own padding outside, so it lines up with the feedback label below. */}
        <InlineEditableText
          text={answer.optionText}
          testId={LEARNING_HANDLES.QUIZ_ANSWER_TEXT}
          onChange={(optionText) => onChange({ optionText })}
          className="mx-0 block min-w-[8ch] flex-1 sm:min-w-0"
        />
        {kind === "matching" && (
          <>
            <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-mds-text-muted" />
            <InlineEditableText
              text={answer.matchedWord}
              testId={LEARNING_HANDLES.QUIZ_MATCH}
              onChange={(matchedWord) => onChange({ matchedWord })}
              placeholder={t("studentLessonView.editMode.answerEditor.pairPlaceholder")}
              className="mx-0 block min-w-[8ch] flex-1 sm:min-w-0"
            />
          </>
        )}
        {/* Keep the controls together if the answer and its controls cannot fit on one line. */}
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-mds-8 sm:contents">
          {kind === "single" && (
            <label className="flex shrink-0 cursor-pointer items-center gap-mds-8 text-mds-body-sm text-mds-text-secondary">
              <RadioGroupItem
                value={answer.sortableId}
                data-testid={LEARNING_HANDLES.QUIZ_ANSWER_CORRECT}
              />
              {t("studentLessonView.editMode.answerEditor.correct")}
            </label>
          )}
          {kind === "multiple" && (
            <label className="flex shrink-0 cursor-pointer items-center gap-mds-8 text-mds-body-sm text-mds-text-secondary">
              <Checkbox
                data-testid={LEARNING_HANDLES.QUIZ_ANSWER_CORRECT}
                disabled={locked}
                checked={answer.isCorrect}
                onCheckedChange={(checked) => onCorrectChange(checked === true)}
              />
              {t("studentLessonView.editMode.answerEditor.correct")}
            </label>
          )}
          {kind === "trueOrFalse" && (
            <TrueFalseSwitch
              disabled={locked}
              isTrue={answer.isCorrect}
              onChange={onCorrectChange}
            />
          )}
          <button
            type="button"
            aria-label={t("studentLessonView.editMode.answerEditor.feedback")}
            aria-pressed={isFeedbackOpen}
            data-testid={LEARNING_HANDLES.QUIZ_ANSWER_FEEDBACK_TOGGLE}
            onClick={() => setFeedbackOpen(!isFeedbackOpen)}
            className={cn(ICON_BUTTON_CLASS_NAME, isFeedbackOpen && "text-primary-700")}
          >
            <MessageSquareText aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t("studentLessonView.editMode.answerEditor.delete")}
            data-testid={LEARNING_HANDLES.QUIZ_ANSWER_REMOVE}
            disabled={locked}
            onClick={onDelete}
            className={cn(ICON_BUTTON_CLASS_NAME, "hover:bg-destructive/10 hover:text-destructive")}
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
      {isFeedbackOpen && (
        // Lined up under the answer's text: past the drag handle (32px), the gap (8px) and the
        // text field's own padding (8px).
        <div className="pl-mds-48 sm:pr-mds-80">
          <label className="flex flex-col gap-mds-4">
            <span className="text-mds-button-sm font-semibold text-mds-text-muted">
              {t("studentLessonView.editMode.answerEditor.feedback")}
            </span>
            <InlineEditableText
              text={answer.feedback}
              testId={LEARNING_HANDLES.QUIZ_ANSWER_FEEDBACK}
              onChange={(feedback) => onChange({ feedback })}
              placeholder={t("studentLessonView.editMode.answerEditor.feedbackPlaceholder")}
              className="block w-full text-mds-body-sm text-mds-text-secondary"
            />
          </label>
        </div>
      )}
    </li>
  );
}

// A true/false statement is marked one or the other: the design system segmented control, at row height.
function TrueFalseSwitch({
  disabled,
  isTrue,
  onChange,
}: {
  disabled: boolean;
  isTrue: boolean;
  onChange: (isTrue: boolean) => void;
}) {
  const { t } = useTranslation();
  const options = [
    { value: true, label: t("studentLessonView.editMode.answerEditor.trueLabel") },
    { value: false, label: t("studentLessonView.editMode.answerEditor.falseLabel") },
  ];

  return (
    <div
      role="radiogroup"
      aria-label={t("studentLessonView.editMode.answerEditor.correct")}
      className={cn(segmentedControlClassName, "h-9 shrink-0")}
    >
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          role="radio"
          disabled={disabled}
          data-testid={LEARNING_HANDLES.QUIZ_ANSWER_CORRECT}
          aria-checked={isTrue === option.value}
          onClick={() => onChange(option.value)}
          className={getSegmentedControlItemClassName(isTrue === option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
