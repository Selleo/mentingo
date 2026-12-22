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
import { InlineEditableText } from "~/modules/Courses/Lesson/QuizEditMode";

import type { QuizQuestion } from "./types";
import type { DragEndEvent } from "@dnd-kit/core";

export const EDITABLE_ANSWER_LIST_TEST_ID = "quiz-editable-answer-list";

type EditableAnswer = {
  id: string;
  text: string;
  isCorrect: boolean;
  feedback: string;
  matchedWord: string;
  isFeedbackOpen: boolean;
};

type AnswerKind = "single" | "multiple" | "trueOrFalse" | "matching";

export const getAnswerKind = (type: QuizQuestion["type"]): AnswerKind | null =>
  match(type)
    .with("single_choice", "photo_question_single_choice", () => "single" as const)
    .with("multiple_choice", "photo_question_multiple_choice", () => "multiple" as const)
    .with("true_or_false", () => "trueOrFalse" as const)
    .with("matching", () => "matching" as const)
    .otherwise(() => null);

const ICON_BUTTON_CLASS_NAME =
  "grid size-8 shrink-0 place-items-center rounded-mds-field-sm text-mds-text-muted transition-colors hover:bg-primary-100 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]";

type EditableAnswerListProps = {
  question: QuizQuestion;
  kind: AnswerKind;
};

// Quiz edit mode mock: a question's answers as an editor instead of the learner's view. Each answer
// can be dragged into place, marked correct, typed over, given feedback or deleted. Nothing is saved.
export function EditableAnswerList({ question, kind }: EditableAnswerListProps) {
  const { t } = useTranslation();
  const [answers, setAnswers] = useState<EditableAnswer[]>(() =>
    (question.options ?? []).map((option) => ({
      id: option.id,
      text: option.optionText ?? "",
      isCorrect: Boolean(option.isCorrect),
      feedback: option.feedback ?? "",
      matchedWord: option.matchedWord ?? "",
      isFeedbackOpen: Boolean(option.feedback),
    })),
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setAnswers((current) => {
      const from = current.findIndex(({ id }) => id === active.id);
      const to = current.findIndex(({ id }) => id === over.id);
      return arrayMove(current, from, to);
    });
  };

  const updateAnswer = (answerId: string, change: Partial<EditableAnswer>) =>
    setAnswers((current) =>
      current.map((answer) => (answer.id === answerId ? { ...answer, ...change } : answer)),
    );

  // A single choice question has one correct answer: marking one clears the others.
  const setCorrect = (answerId: string, isCorrect: boolean) =>
    setAnswers((current) =>
      current.map((answer) => {
        if (answer.id === answerId) return { ...answer, isCorrect };
        return kind === "single" && isCorrect ? { ...answer, isCorrect: false } : answer;
      }),
    );

  const addAnswer = () =>
    setAnswers((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        text: "",
        isCorrect: false,
        feedback: "",
        matchedWord: "",
        isFeedbackOpen: false,
      },
    ]);

  return (
    <div data-testid={EDITABLE_ANSWER_LIST_TEST_ID} className="flex flex-col">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={answers.map(({ id }) => id)} strategy={verticalListSortingStrategy}>
          {/* Single choice has one correct answer, so its marks are radios in one group. */}
          <RadioGroup
            asChild
            value={answers.find(({ isCorrect }) => isCorrect)?.id ?? ""}
            onValueChange={(answerId) => setCorrect(answerId, true)}
            disabled={kind !== "single"}
            className="flex flex-col gap-mds-4"
          >
            <ul>
              {answers.map((answer) => (
                <EditableAnswerRow
                  key={answer.id}
                  answer={answer}
                  kind={kind}
                  onCorrectChange={(isCorrect) => setCorrect(answer.id, isCorrect)}
                  onFeedbackToggle={() =>
                    updateAnswer(answer.id, { isFeedbackOpen: !answer.isFeedbackOpen })
                  }
                  onDelete={() =>
                    setAnswers((current) => current.filter(({ id }) => id !== answer.id))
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
  answer: EditableAnswer;
  kind: AnswerKind;
  onCorrectChange: (isCorrect: boolean) => void;
  onFeedbackToggle: () => void;
  onDelete: () => void;
};

function EditableAnswerRow({
  answer,
  kind,
  onCorrectChange,
  onFeedbackToggle,
  onDelete,
}: EditableAnswerRowProps) {
  const { t } = useTranslation();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: answer.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex flex-col gap-mds-4 rounded-mds-field bg-mds-bg-surface py-mds-4",
        isDragging && "relative z-10 shadow-lg",
      )}
    >
      <div className="flex items-center gap-mds-8">
        <button
          type="button"
          ref={setActivatorNodeRef}
          aria-label={t("studentLessonView.editMode.answerEditor.drag")}
          className={cn(ICON_BUTTON_CLASS_NAME, "cursor-grab active:cursor-grabbing")}
          {...attributes}
          {...listeners}
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
        {/* Keeps the text's own padding outside, so it lines up with the feedback label below. */}
        <InlineEditableText text={answer.text} className="mx-0 block min-w-0 flex-1" />
        {kind === "matching" && (
          <>
            <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-mds-text-muted" />
            <InlineEditableText
              text={answer.matchedWord}
              placeholder={t("studentLessonView.editMode.answerEditor.pairPlaceholder")}
              className="mx-0 block min-w-0 flex-1"
            />
          </>
        )}
        {kind === "single" && (
          <label className="flex shrink-0 cursor-pointer items-center gap-mds-8 text-mds-body-sm text-mds-text-secondary">
            <RadioGroupItem value={answer.id} />
            {t("studentLessonView.editMode.answerEditor.correct")}
          </label>
        )}
        {kind === "multiple" && (
          <label className="flex shrink-0 cursor-pointer items-center gap-mds-8 text-mds-body-sm text-mds-text-secondary">
            <Checkbox
              checked={answer.isCorrect}
              onCheckedChange={(checked) => onCorrectChange(checked === true)}
            />
            {t("studentLessonView.editMode.answerEditor.correct")}
          </label>
        )}
        {kind === "trueOrFalse" && (
          <TrueFalseSwitch isTrue={answer.isCorrect} onChange={onCorrectChange} />
        )}
        <button
          type="button"
          aria-label={t("studentLessonView.editMode.answerEditor.feedback")}
          aria-pressed={answer.isFeedbackOpen}
          onClick={onFeedbackToggle}
          className={cn(ICON_BUTTON_CLASS_NAME, answer.isFeedbackOpen && "text-primary-700")}
        >
          <MessageSquareText aria-hidden="true" className="size-4" />
        </button>
        <button
          type="button"
          aria-label={t("studentLessonView.editMode.answerEditor.delete")}
          onClick={onDelete}
          className={cn(ICON_BUTTON_CLASS_NAME, "hover:bg-destructive/10 hover:text-destructive")}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </button>
      </div>
      {answer.isFeedbackOpen && (
        // Lined up under the answer's text: past the drag handle (32px), the gap (8px) and the
        // text field's own padding (8px).
        <div className="pl-mds-48 pr-mds-80">
          <label className="flex flex-col gap-mds-4">
            <span className="text-mds-button-sm font-semibold text-mds-text-muted">
              {t("studentLessonView.editMode.answerEditor.feedback")}
            </span>
            <InlineEditableText
              text={answer.feedback}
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
  isTrue,
  onChange,
}: {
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
