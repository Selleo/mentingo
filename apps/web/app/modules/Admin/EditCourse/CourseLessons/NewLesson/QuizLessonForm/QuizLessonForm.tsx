import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { Icon } from "~/components/Icon";
import { SortableList } from "~/components/SortableList";
import { Button } from "~/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormMessage } from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useLessonLeaveConfirmation } from "~/hooks/useLessonLeaveConfirmation";
import DeleteConfirmationModal from "~/modules/Admin/components/DeleteConfirmationModal";
import LeaveConfirmationModal from "~/modules/Admin/components/LeaveConfirmationModal";
import { MissingTranslationsAlert } from "~/modules/Admin/EditCourse/components/MissingTranslationsAlert";
import { QuestionType } from "~/modules/Admin/EditCourse/CourseLessons/NewLesson/QuizLessonForm/QuizLessonForm.types";

import { QUIZ_LESSON_FORM_HANDLES } from "../../../../../../../e2e/data/curriculum/handles";
import { ContentTypes, DeleteContentType } from "../../../EditCourse.types";
import Breadcrumb from "../components/Breadcrumb";

import AnswerSelectQuestion from "./components/AnswerSelectQuestion";
import FillInTheBlanksQuestion from "./components/FillInTheBlanksQuestion";
import MatchingQuestion from "./components/MatchingQuestion";
import PhotoQuestion from "./components/PhotoQuestion";
import QuestionSelector from "./components/QuestionSelector";
import QuestionWrapper from "./components/QuestionWrapper";
import QuizSettingsSection from "./components/QuizSettingsSection";
import ScaleQuestion from "./components/ScaleQuestion";
import TrueOrFalseQuestion from "./components/TrueOrFalseQuestion";
import { useQuizLessonForm } from "./hooks/useQuizLessonForm";
import { findBaseLanguageQuestion } from "./quizTranslationPlaceholders";

import type { Question, QuestionOption } from "./QuizLessonForm.types";
import type { QuizLessonFormValues } from "./validators/quizLessonFormSchema";
import type { Chapter, Lesson } from "../../../EditCourse.types";
import type { SupportedLanguages } from "@repo/shared";
import type { UseFormReturn } from "react-hook-form";

type QuizLessonProps = {
  setContentTypeToDisplay: (contentTypeToDisplay: string) => void;
  chapterToEdit: Chapter | null;
  lessonToEdit: Lesson | null;
  baseLanguageLesson: Lesson | null;
  setSelectedLesson: (lesson: Lesson | null) => void;
  language: SupportedLanguages;
  baseLanguage: SupportedLanguages;
  readOnly?: boolean;
};

const QuizLessonForm = ({
  setContentTypeToDisplay,
  chapterToEdit,
  lessonToEdit,
  baseLanguageLesson,
  setSelectedLesson,
  language,
  baseLanguage,
  readOnly = false,
}: QuizLessonProps) => {
  const [isAttemptsLimitEnabled, setIsAttemptsLimitEnabled] = useState(
    lessonToEdit ? lessonToEdit.attemptsLimit !== null : false,
  );

  const { form, onSubmit, onDelete } = useQuizLessonForm({
    setContentTypeToDisplay,
    chapterToEdit,
    lessonToEdit,
    isAttemptsLimitEnabled,
    language,
  });
  const { t } = useTranslation();
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [openQuestionIndexes, setOpenQuestionIndexes] = useState<Set<string>>(new Set());

  const isStructureLocked = readOnly || Boolean(lessonToEdit && language !== baseLanguage);
  const leaveLessonForm = useCallback(
    () => setContentTypeToDisplay(ContentTypes.EMPTY),
    [setContentTypeToDisplay],
  );
  const {
    handleCancel,
    isLeaveModalOpen,
    onCancelLeaveModal,
    onDiscardLeaveModal,
    setIsCurrectFormDirty,
  } = useLessonLeaveConfirmation(leaveLessonForm);

  const questions = form.watch("questions");
  const { isDirty } = form.formState;

  const onCloseModal = () => {
    setIsDeleteModalOpen(false);
  };

  const onClickDelete = () => {
    setIsDeleteModalOpen(true);
  };

  useEffect(() => {
    setIsCurrectFormDirty(isDirty);
  }, [isDirty, setIsCurrectFormDirty]);

  const addQuestion = useCallback(
    (questionType: QuestionType) => {
      if (isStructureLocked) return;

      const questions = form.getValues("questions") || [];

      const getOptionsForQuestionType = (type: QuestionType): QuestionOption[] => {
        const singleChoiceTypes = [
          QuestionType.SINGLE_CHOICE,
          QuestionType.MULTIPLE_CHOICE,
          QuestionType.PHOTO_QUESTION_SINGLE_CHOICE,
          QuestionType.PHOTO_QUESTION_MULTIPLE_CHOICE,
        ];

        const noOptionsRequiredTypes = [
          QuestionType.FILL_IN_THE_BLANKS_TEXT,
          QuestionType.FILL_IN_THE_BLANKS_DND,
          QuestionType.BRIEF_RESPONSE,
          QuestionType.DETAILED_RESPONSE,
        ];

        if (type === QuestionType.MATCHING) {
          return [1, 2].map((displayOrder) => ({
            sortableId: crypto.randomUUID(),
            optionText: "",
            matchedWord: "",
            isCorrect: true,
            displayOrder,
          }));
        }

        if (type === QuestionType.SCALE_1_5) {
          return [
            { sortableId: crypto.randomUUID(), optionText: "1", isCorrect: false, displayOrder: 1 },
            { sortableId: crypto.randomUUID(), optionText: "2", isCorrect: false, displayOrder: 2 },
            { sortableId: crypto.randomUUID(), optionText: "3", isCorrect: false, displayOrder: 3 },
            { sortableId: crypto.randomUUID(), optionText: "4", isCorrect: false, displayOrder: 4 },
            { sortableId: crypto.randomUUID(), optionText: "5", isCorrect: false, displayOrder: 5 },
          ];
        }

        if (singleChoiceTypes.includes(type)) {
          return [
            { sortableId: crypto.randomUUID(), optionText: "", isCorrect: false, displayOrder: 1 },
            { sortableId: crypto.randomUUID(), optionText: "", isCorrect: false, displayOrder: 2 },
          ];
        }

        if (!noOptionsRequiredTypes.includes(type)) {
          return [
            { sortableId: crypto.randomUUID(), optionText: "", isCorrect: false, displayOrder: 1 },
          ];
        }

        return [];
      };

      const options = getOptionsForQuestionType(questionType);

      const newQuestion: Question = {
        sortableId: crypto.randomUUID(),
        title: "",
        type: questionType as QuestionType,
        displayOrder: questions.length + 1,
        options: options,
      };

      form.setValue("questions", [...questions, newQuestion], { shouldDirty: true });

      setOpenQuestionIndexes((prev) => new Set(prev).add(newQuestion.sortableId));
    },
    [form, isStructureLocked],
  );

  const handleToggleQuestion = (sortableId: string) => {
    setOpenQuestionIndexes((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(sortableId)) {
        newSet.delete(sortableId);
      } else {
        newSet.add(sortableId);
      }
      return newSet;
    });
  };
  const renderQuestion = useCallback(
    (
      question: Question,
      questionIndex: number,
      form: UseFormReturn<QuizLessonFormValues>,
      dragTrigger: React.ReactNode,
    ) => {
      const baseLanguageQuestion = findBaseLanguageQuestion(
        baseLanguageLesson?.questions,
        question,
        questionIndex,
      );

      return (
        <QuestionWrapper
          key={questionIndex}
          questionType={question.type}
          questionIndex={questionIndex}
          form={form}
          dragTrigger={dragTrigger}
          item={question}
          isOpen={openQuestionIndexes.has(question.sortableId)}
          handleToggle={() => handleToggleQuestion(question.sortableId)}
          isStructureLocked={isStructureLocked}
          baseLanguageQuestion={baseLanguageQuestion}
        >
          {match(question.type)
            .with(QuestionType.SINGLE_CHOICE, QuestionType.MULTIPLE_CHOICE, () => (
              <AnswerSelectQuestion
                questionIndex={questionIndex}
                form={form}
                isStructureLocked={isStructureLocked}
                baseLanguageQuestion={baseLanguageQuestion}
              />
            ))
            .with(QuestionType.TRUE_OR_FALSE, () => (
              <TrueOrFalseQuestion
                questionIndex={questionIndex}
                form={form}
                isStructureLocked={isStructureLocked}
                baseLanguageQuestion={baseLanguageQuestion}
              />
            ))
            .with(
              QuestionType.PHOTO_QUESTION_SINGLE_CHOICE,
              QuestionType.PHOTO_QUESTION_MULTIPLE_CHOICE,
              () => (
                <PhotoQuestion
                  questionIndex={questionIndex}
                  form={form}
                  lessonToEdit={lessonToEdit}
                  isStructureLocked={isStructureLocked}
                  baseLanguageQuestion={baseLanguageQuestion}
                />
              ),
            )
            .with(QuestionType.MATCHING, () => (
              <MatchingQuestion
                questionIndex={questionIndex}
                form={form}
                isStructureLocked={isStructureLocked}
                baseLanguageQuestion={baseLanguageQuestion}
              />
            ))
            .with(QuestionType.FILL_IN_THE_BLANKS_TEXT, QuestionType.FILL_IN_THE_BLANKS_DND, () => (
              <FillInTheBlanksQuestion
                questionIndex={questionIndex}
                questionType={question.type}
                form={form}
                isStructureLocked={isStructureLocked}
                readOnly={readOnly}
                baseLanguageQuestion={baseLanguageQuestion}
              />
            ))
            .with(QuestionType.SCALE_1_5, () => (
              <ScaleQuestion
                questionIndex={questionIndex}
                form={form}
                isStructureLocked={isStructureLocked}
                baseLanguageQuestion={baseLanguageQuestion}
              />
            ))
            .otherwise(() => null)}
        </QuestionWrapper>
      );
    },
    [baseLanguageLesson?.questions, lessonToEdit, openQuestionIndexes, isStructureLocked, readOnly],
  );

  useEffect(() => {
    setIsAttemptsLimitEnabled(lessonToEdit ? lessonToEdit.attemptsLimit !== null : false);
  }, [lessonToEdit]);

  const hasMissingTranslations = (() => {
    if (!lessonToEdit) return false;

    if (!lessonToEdit.title?.trim()) return true;

    return (
      lessonToEdit.questions?.some((question) => {
        const questionTitleMissing = !question.title?.trim();

        const descriptionRequired =
          question.type === QuestionType.FILL_IN_THE_BLANKS_DND ||
          question.type === QuestionType.FILL_IN_THE_BLANKS_TEXT;
        const descriptionMissing =
          descriptionRequired && (!question.description || !question.description.trim());

        const optionsMissing =
          question.options?.some((option) => !option.optionText?.trim()) ?? false;

        const matchedWordsMissing =
          question.type === QuestionType.MATCHING &&
          (question.options?.some((option) => !option.matchedWord?.trim()) ?? false);

        return questionTitleMissing || descriptionMissing || optionsMissing || matchedWordsMissing;
      }) ?? false
    );
  })();

  const onSwitchChange = (checked: boolean) => {
    setIsAttemptsLimitEnabled(checked);

    if (!checked) {
      form.setValue("attemptsLimit", null);
      form.setValue("quizCooldownInHours", null);
    }
  };

  return (
    <div data-testid={QUIZ_LESSON_FORM_HANDLES.ROOT} className="w-full max-w-full">
      <div className="w-full max-w-full rounded-lg bg-white p-8 shadow-mds-beautiful">
        {hasMissingTranslations && <MissingTranslationsAlert />}
        {!lessonToEdit && (
          <Breadcrumb
            lessonLabel={t("common.lessonTypes.quiz")}
            setContentTypeToDisplay={setContentTypeToDisplay}
            setSelectedLesson={setSelectedLesson}
          />
        )}
        <div className="h5 mb-6 text-neutral-950">
          {lessonToEdit ? (
            <>
              <span className="text-neutral-600">
                {t("adminCourseView.curriculum.other.edit")}{" "}
              </span>
              <span className="font-bold break-words">{lessonToEdit.title}</span>
            </>
          ) : (
            t("adminCourseView.curriculum.other.create")
          )}
        </div>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <Label htmlFor="title" className="body-base-md">
                    <span className="mr-1 text-red-500">*</span>
                    {t("adminCourseView.curriculum.lesson.field.title")}
                  </Label>
                  <FormControl>
                    <Input
                      data-testid={QUIZ_LESSON_FORM_HANDLES.TITLE_INPUT}
                      id="title"
                      {...field}
                      placeholder={isStructureLocked ? baseLanguageLesson?.title : undefined}
                      required
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <QuizSettingsSection
              form={form}
              lessonToEdit={lessonToEdit}
              questionsCount={questions?.length || 0}
              isAttemptsLimitEnabled={isAttemptsLimitEnabled}
              isStructureLocked={isStructureLocked}
              readOnly={readOnly}
              onSwitchChange={onSwitchChange}
            />

            <div className="mt-5">
              <Label className="body-base-md">
                <span className="body-base-md mr-1 text-red-500">*</span>{" "}
                {t("adminCourseView.curriculum.lesson.field.questions")}
                <span className="text-neutral-600"> ({questions?.length || 0})</span>
              </Label>
            </div>

            {questions && questions.length > 0 && (
              <SortableList<Question>
                items={questions}
                onChange={(updatedItems) => {
                  if (isStructureLocked) return;
                  form.setValue(`questions`, updatedItems, { shouldDirty: true });
                }}
                className="grid grid-cols-1"
                renderItem={(item, index: number) => {
                  const dragTrigger = !isStructureLocked ? (
                    <SortableList.DragHandle>
                      <Icon name="DragAndDropIcon" className="cursor-move" />
                    </SortableList.DragHandle>
                  ) : undefined;

                  return (
                    <SortableList.Item id={item.sortableId}>
                      {renderQuestion(item, index, form, dragTrigger)}
                    </SortableList.Item>
                  );
                }}
              />
            )}

            <QuestionSelector addQuestion={addQuestion} disabled={isStructureLocked} />
            <div className="mt-4 flex space-x-4">
              <Button data-testid={QUIZ_LESSON_FORM_HANDLES.SAVE_BUTTON} type="submit">
                {t("common.button.save")}
              </Button>
              {lessonToEdit ? (
                <Button
                  data-testid={QUIZ_LESSON_FORM_HANDLES.DELETE_BUTTON}
                  type="button"
                  onClick={onClickDelete}
                  className="bg-color-white border border-neutral-300 text-error-700"
                >
                  {t("common.button.delete")}
                </Button>
              ) : (
                <Button
                  data-testid={QUIZ_LESSON_FORM_HANDLES.CANCEL_BUTTON}
                  className="bg-color-white border border-neutral-300 text-error-700"
                  type="button"
                  onClick={handleCancel}
                >
                  {t("common.button.cancel")}
                </Button>
              )}
            </div>
          </form>
        </Form>
      </div>
      <DeleteConfirmationModal
        open={isDeleteModalOpen}
        onClose={onCloseModal}
        onDelete={onDelete}
        contentType={DeleteContentType.QUIZ}
        testIds={{ confirmButton: QUIZ_LESSON_FORM_HANDLES.DELETE_CONFIRM_BUTTON }}
      />
      <LeaveConfirmationModal
        open={isLeaveModalOpen || false}
        onCancel={onCancelLeaveModal}
        onDiscard={onDiscardLeaveModal}
      />
    </div>
  );
};

export default QuizLessonForm;
