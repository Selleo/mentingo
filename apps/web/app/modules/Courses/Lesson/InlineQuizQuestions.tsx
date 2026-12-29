import { ASSESSMENT_SCORING_MODES } from "@repo/shared";
import { Fragment, useId, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { Switch } from "~/components/ui/switch";
import { Textarea } from "~/components/ui/textarea";
import { cn } from "~/lib/utils";
import DeleteConfirmationModal from "~/modules/Admin/components/DeleteConfirmationModal";
import { QuestionType } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";
import { DeleteContentType } from "~/modules/Admin/EditCourse/EditCourse.types";
import { BLOCK_DIFF_STATUS } from "~/modules/CourseAuthoring/review/curriculumReview.constants";

import { LEARNING_HANDLES } from "../../../../e2e/data/learning/handles";

import { EditableAnswerList, getAnswerKind } from "./Question/EditableAnswerList";
import { EditableFillInTheBlanks } from "./Question/EditableFillInTheBlanks";
import { EditableQuestionPhoto } from "./Question/EditableQuestionPhoto";
import { QuestionCard } from "./Question/QuestionCard";
import { ScaleQuestionOptionsList } from "./Question/ScaleQuestion/ScaleQuestionOptionsList";
import { isFillQuestion, makeQuestion } from "./quizAuthoring";
import { QuizQuestionDiff } from "./QuizDiff";
import { QuestionActionsProvider, QuizEditModeProvider, type QuestionEditor } from "./QuizEditMode";
import { QuizQuestionInserter } from "./QuizQuestionInserter";
import { QuizQuestionToolbar } from "./QuizQuestionToolbar";

import type { Question } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";
import type { QuizLessonFormValues } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/validators/quizLessonFormSchema";
import type { QuestionDiffEntry } from "~/modules/CourseAuthoring/review/quizDiff";

type Props = {
  locked: boolean;
  onUploading: (id: string, pending: boolean) => void;
  errors: Map<number, string>;
  /** Set while the quiz is locked and shows how it differs from the saved version. */
  changes?: QuestionDiffEntry[];
};

const instruction = (type: QuestionType) =>
  match(type)
    .with(
      QuestionType.SINGLE_CHOICE,
      QuestionType.PHOTO_QUESTION_SINGLE_CHOICE,
      () => "singleChoice" as const,
    )
    .with(
      QuestionType.MULTIPLE_CHOICE,
      QuestionType.PHOTO_QUESTION_MULTIPLE_CHOICE,
      () => "multipleChoice" as const,
    )
    .with(QuestionType.MATCHING, () => "matching" as const)
    .with(QuestionType.TRUE_OR_FALSE, () => "trueOrFalseQuestion" as const)
    .with(QuestionType.BRIEF_RESPONSE, () => "oneOrTwoWordSentence" as const)
    .with(QuestionType.DETAILED_RESPONSE, () => "threeOrFiveWordSentence" as const)
    .with(
      QuestionType.FILL_IN_THE_BLANKS_DND,
      QuestionType.FILL_IN_THE_BLANKS_TEXT,
      () => "fillInTheBlanks" as const,
    )
    .with(QuestionType.SCALE_1_5, () => "scale_1_5" as const)
    .exhaustive();

function InlineQuestionCard({
  editing,
  number,
  onUploading,
}: {
  editing: QuestionEditor;
  number: number;
  onUploading: Props["onUploading"];
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const { question, update, locked } = editing;
  const { type, options } = question;
  const kind = getAnswerKind(type);
  const photo =
    type === QuestionType.PHOTO_QUESTION_SINGLE_CHOICE ||
    type === QuestionType.PHOTO_QUESTION_MULTIPLE_CHOICE;
  const open = type === QuestionType.BRIEF_RESPONSE || type === QuestionType.DETAILED_RESPONSE;

  return (
    <QuestionCard
      title={question.title}
      questionNumber={number}
      titleId={titleId}
      questionType={instruction(type)}
      hasAnswerFeedback={Boolean(kind)}
    >
      {photo && <EditableQuestionPhoto editing={editing} onUploading={onUploading} />}
      {kind && <EditableAnswerList editing={editing} kind={kind} />}
      {isFillQuestion(type) && <EditableFillInTheBlanks editing={editing} />}
      {type === QuestionType.SCALE_1_5 && (
        <ScaleQuestionOptionsList
          questionId={question.sortableId}
          labelledBy={titleId}
          isCompleted={false}
          isPreviewMode
          options={(options ?? []).map(({ sortableId, optionText }) => ({
            id: sortableId,
            optionText,
            isStudentAnswer: false,
          }))}
          onLabelChange={(index, label) =>
            update({
              options: options?.map((option, position) =>
                position === index ? { ...option, optionText: label } : option,
              ),
            })
          }
        />
      )}
      {open && (
        <>
          <Textarea
            disabled
            rows={5}
            aria-labelledby={titleId}
            placeholder={t("studentLessonView.placeholder.openQuestion")}
          />
          <label className="flex items-center gap-mds-8 text-mds-body-sm">
            <Switch
              disabled={locked}
              data-testid={LEARNING_HANDLES.QUIZ_REVIEW_REQUIRED}
              checked={Boolean(question.requiresReview)}
              onCheckedChange={(requiresReview) => update({ requiresReview })}
            />
            {t("adminCourseView.curriculum.lesson.other.requiresReview")}
          </label>
        </>
      )}
      {type === QuestionType.MATCHING && (
        <label className="flex items-center gap-mds-8 text-mds-body-sm">
          <Switch
            disabled={locked}
            data-testid={LEARNING_HANDLES.QUIZ_PARTIAL_CREDIT}
            checked={question.scoringMode === ASSESSMENT_SCORING_MODES.PARTIAL}
            onCheckedChange={(partial) =>
              update({
                scoringMode: partial
                  ? ASSESSMENT_SCORING_MODES.PARTIAL
                  : ASSESSMENT_SCORING_MODES.ALL_OR_NOTHING,
              })
            }
          />
          {t("adminCourseView.curriculum.lesson.other.matchingScoringPartial")}
        </label>
      )}
    </QuestionCard>
  );
}

export function InlineQuizQuestions({ locked, onUploading, errors, changes = [] }: Props) {
  const { t } = useTranslation();
  const form = useFormContext<QuizLessonFormValues>();
  const questions = useWatch({ control: form.control, name: "questions" });
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const removed = changes.filter(({ status }) => status === BLOCK_DIFF_STATUS.REMOVED);
  const kept = changes.filter(({ status }) => status !== BLOCK_DIFF_STATUS.REMOVED);

  function replace(next: Question[]) {
    form.setValue("questions", next, { shouldDirty: true });
  }
  function add(index: number, type: QuestionType) {
    const next = form.getValues("questions").slice();
    next.splice(index, 0, makeQuestion(type, t));
    replace(next);
  }
  function move(index: number, direction: "up" | "down") {
    const destination = direction === "up" ? index - 1 : index + 1;
    const next = form.getValues("questions").slice();
    if (destination < 0 || destination >= next.length) return;
    [next[index], next[destination]] = [next[destination], next[index]];
    replace(next);
  }

  return (
    <div className="flex flex-col gap-y-4">
      {!locked && (
        <QuizQuestionInserter
          onAdd={(type) => add(0, type)}
          isAlwaysShown={questions.length === 0}
        />
      )}
      {questions.map((question, index) => {
        const id = question.sortableId;
        const editing: QuestionEditor = {
          question,
          locked,
          update: (patch) => {
            // An upload may finish after a move, delete, or another edit.
            const current = form.getValues("questions");
            const position = current.findIndex((item) => item.sortableId === id);
            if (position === -1) return;
            form.setValue(
              `questions.${position}`,
              { ...current[position], ...patch },
              { shouldDirty: true },
            );
          },
        };

        const change = kept[index];
        if (change && change.status !== BLOCK_DIFF_STATUS.UNCHANGED)
          return <QuizQuestionDiff key={id} entry={change} number={index + 1} />;

        return (
          <Fragment key={id}>
            <div
              className={cn("relative", change && "opacity-60")}
              data-testid={LEARNING_HANDLES.QUIZ_QUESTION}
            >
              <QuizEditModeProvider value={editing}>
                <QuestionActionsProvider
                  actions={
                    !locked && (
                      <QuizQuestionToolbar
                        canMoveUp={index > 0}
                        canMoveDown={index < questions.length - 1}
                        onMove={(direction) => move(index, direction)}
                        onDelete={() => setDeletingId(id)}
                      />
                    )
                  }
                >
                  <InlineQuestionCard
                    editing={editing}
                    number={index + 1}
                    onUploading={onUploading}
                  />
                </QuestionActionsProvider>
              </QuizEditModeProvider>
              {errors.has(index) && (
                <p role="alert" className="mt-mds-4 text-mds-body-sm text-destructive">
                  {errors.get(index)}
                </p>
              )}
            </div>
            {!locked && <QuizQuestionInserter onAdd={(type) => add(index + 1, type)} />}
          </Fragment>
        );
      })}
      {removed.map((entry, index) => (
        <QuizQuestionDiff key={index} entry={entry} number={questions.length + index + 1} />
      ))}
      <DeleteConfirmationModal
        open={deletingId !== null}
        contentType={DeleteContentType.QUESTION}
        onClose={() => setDeletingId(null)}
        onDelete={() => {
          replace(
            form.getValues("questions").filter(({ sortableId }) => sortableId !== deletingId),
          );
          setDeletingId(null);
        }}
      />
    </div>
  );
}
