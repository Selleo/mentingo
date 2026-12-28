import { Fragment, useCallback, useRef, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { Question } from "app/modules/Courses/Lesson/Question";
import DeleteConfirmationModal from "~/modules/Admin/components/DeleteConfirmationModal";
import { DeleteContentType } from "~/modules/Admin/EditCourse/EditCourse.types";

import { LessonNoteCommentPopover } from "./LessonNoteCommentPopover";
import { lessonPrototypeEnabled } from "./lessonPrototype";
import { QUIZ_AI_COMMENT_EVENT } from "./LessonQuizAiPanel";
import { QuestionActionsProvider, QuizEditModeProvider } from "./QuizEditMode";
import { QuizQuestionInserter } from "./QuizQuestionInserter";
import { createMockQuestion } from "./quizQuestionMock";
import { QuizQuestionToolbar } from "./QuizQuestionToolbar";

import type { QuizAiCommentDetail } from "./LessonQuizAiPanel";
import type { ReactNode } from "react";
import type { GetLessonByIdResponse } from "~/api/generated-api";

type Questions = NonNullable<GetLessonByIdResponse["data"]["quizDetails"]>["questions"];
type QuizQuestion = Questions[number];

type QuestionsProps = {
  questions: Questions;
  isQuizCompleted?: boolean;
  lessonId: string;
  /**
   * Edit mode mock: a line with a plus between questions adds a new one, and each question has a
   * toolbar to move, ask AI about or delete it. Nothing is saved.
   */
  canAddQuestions?: boolean;
};

/** Number the rendered sequence independently of legacy persisted ordering offsets. */
export const Questions = ({
  questions,
  isQuizCompleted = false,
  lessonId,
  canAddQuestions = false,
}: QuestionsProps) => {
  if (lessonPrototypeEnabled && canAddQuestions) {
    return <EditableQuestions questions={questions} lessonId={lessonId} />;
  }

  return questions
    .filter(Boolean)
    .map((question, index) => (
      <Question
        key={question.id}
        question={{ ...question, displayOrder: index + 1 }}
        isCompleted={isQuizCompleted}
        lessonId={lessonId}
      />
    ));
};

// The quiz in edit mode: the questions are kept here, so adding, moving and deleting them changes
// only what is shown.
function EditableQuestions({ questions, lessonId }: { questions: Questions; lessonId: string }) {
  const { t } = useTranslation();
  const [shownQuestions, setShownQuestions] = useState(() => questions.filter(Boolean));
  const [mockQuestionIds, setMockQuestionIds] = useState<Set<string>>(() => new Set());

  const addQuestion = (index: number, type: QuizQuestion["type"]) => {
    const question = createMockQuestion(type, {
      title: t("studentLessonView.editMode.newQuestion.title"),
      option: (number) => t("studentLessonView.editMode.newQuestion.option", { number }),
      blanksSentence: t("studentLessonView.editMode.newQuestion.blanks", {
        blank: "{{blank}}",
        interpolation: { escapeValue: false },
      }),
      pair: (number) => t("studentLessonView.editMode.newQuestion.pair", { number }),
    });
    setMockQuestionIds((current) => new Set(current).add(question.id));
    setShownQuestions((current) => [...current.slice(0, index), question, ...current.slice(index)]);
  };

  const moveQuestion = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    setShownQuestions((current) => {
      if (targetIndex < 0 || targetIndex >= current.length) return current;
      const reordered = [...current];
      [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
      return reordered;
    });
  };

  // The trash button asks first, as in the course editor.
  const [questionIdToDelete, setQuestionIdToDelete] = useState<string | null>(null);

  const deleteQuestion = (questionId: string) =>
    setShownQuestions((current) => current.filter(({ id }) => id !== questionId));

  // The AI button opens a comment field above the question, as on a lesson's text; the comment
  // goes to the AI panel beside the quiz, which starts on it at once.
  const [commentQuestionId, setCommentQuestionId] = useState<string | null>(null);
  const questionElements = useRef(new Map<string, HTMLDivElement>());
  const closeComment = useCallback(() => setCommentQuestionId(null), []);

  const sendComment = (questionNumber: number, comment: string) => {
    const detail: QuizAiCommentDetail = {
      quote: `${t("studentLessonView.other.question")} ${questionNumber}`,
      comment,
    };
    window.dispatchEvent(new CustomEvent(QUIZ_AI_COMMENT_EVENT, { detail }));
    setCommentQuestionId(null);
  };

  return (
    <QuizEditModeProvider>
      <QuizQuestionInserter
        onAdd={(type) => addQuestion(0, type)}
        isAlwaysShown={shownQuestions.length === 0}
      />
      {shownQuestions.map((question, index) => {
        const shownQuestion = (
          <Question
            question={{ ...question, displayOrder: index + 1 }}
            isCompleted={false}
            lessonId={lessonId}
          />
        );

        return (
          <Fragment key={question.id}>
            <div
              className="relative"
              ref={(element) => {
                if (element) questionElements.current.set(question.id, element);
                else questionElements.current.delete(question.id);
              }}
            >
              {commentQuestionId === question.id && (
                <LessonNoteCommentPopover
                  top={0}
                  left={(questionElements.current.get(question.id)?.clientWidth ?? 0) - 160}
                  containerWidth={questionElements.current.get(question.id)?.clientWidth ?? 0}
                  onClose={closeComment}
                  onSubmit={(comment) => sendComment(index + 1, comment)}
                />
              )}
              <QuestionActionsProvider
                actions={
                  <QuizQuestionToolbar
                    canMoveUp={index > 0}
                    canMoveDown={index < shownQuestions.length - 1}
                    onMove={(direction) => moveQuestion(index, direction)}
                    onAiClick={() => setCommentQuestionId(question.id)}
                    onDelete={() => setQuestionIdToDelete(question.id)}
                  />
                }
              >
                {mockQuestionIds.has(question.id) ? (
                  <MockQuestionForm>{shownQuestion}</MockQuestionForm>
                ) : (
                  shownQuestion
                )}
              </QuestionActionsProvider>
            </div>
            <QuizQuestionInserter onAdd={(type) => addQuestion(index + 1, type)} />
          </Fragment>
        );
      })}
      <DeleteConfirmationModal
        open={questionIdToDelete !== null}
        contentType={DeleteContentType.QUESTION}
        onClose={() => setQuestionIdToDelete(null)}
        onDelete={() => {
          if (questionIdToDelete) deleteQuestion(questionIdToDelete);
          setQuestionIdToDelete(null);
        }}
      />
    </QuizEditModeProvider>
  );
}

// An added mock question answers into a form of its own: the quiz's form only knows the saved
// questions and would keep dropping (and the question re-adding) answers it does not expect.
function MockQuestionForm({ children }: { children: ReactNode }) {
  const form = useForm();
  return <FormProvider {...form}>{children}</FormProvider>;
}
