import { useState, useEffect, useCallback } from "react";
import { useFormContext } from "react-hook-form";

import { InlineEditableText } from "~/modules/Courses/Lesson/QuizEditMode";

import { LEARNING_HANDLES } from "../../../../../../e2e/data/learning/handles";

import type { QuizQuestionOption } from "../types";

type ScaleQuestionOptionsListProps = {
  options: Pick<QuizQuestionOption, "id" | "optionText" | "isStudentAnswer">[];
  onLabelChange?: (index: number, label: string) => void;
  questionId: string;
  labelledBy: string;
  isCompleted: boolean;
  isPreviewMode: boolean;
};

export const ScaleQuestionOptionsList = ({
  options,
  questionId,
  labelledBy,
  onLabelChange,
  isCompleted,
  isPreviewMode,
}: ScaleQuestionOptionsListProps) => {
  const { setValue, getValues } = useFormContext();
  const optionFieldId = "singleAnswerQuestions";

  const visibleOptions = options.slice(0, 5);
  const totalSteps = visibleOptions.length;

  const studentAnswerIndex = visibleOptions.findIndex((o) => Boolean(o.isStudentAnswer));

  const [currentIndex, setCurrentIndex] = useState<number>(
    studentAnswerIndex !== -1 ? studentAnswerIndex : 0,
  );

  useEffect(() => {
    if (studentAnswerIndex !== -1) {
      setCurrentIndex(studentAnswerIndex);
    }
  }, [studentAnswerIndex]);

  const isDisabled = isCompleted || isPreviewMode;

  const updateFormValue = useCallback(
    (selectedIndex: number) => {
      const selectedOption = visibleOptions[selectedIndex];
      if (!selectedOption) return;

      const updatedAnswers = visibleOptions.reduce<Record<string, string | null>>((acc, option) => {
        if (option.id === selectedOption.id) {
          acc[option.id] = option.id;
        } else {
          acc[option.id] = null;
        }
        return acc;
      }, {});

      setValue(`${optionFieldId}.${questionId}`, updatedAnswers, { shouldDirty: true });
    },
    [visibleOptions, setValue, optionFieldId, questionId],
  );

  useEffect(() => {
    if (!isDisabled) {
      const currentFormValues = getValues(`${optionFieldId}.${questionId}`);
      if (!currentFormValues) {
        updateFormValue(studentAnswerIndex !== -1 ? studentAnswerIndex : 0);
      }
    }
  }, [questionId, studentAnswerIndex, isDisabled, getValues, updateFormValue, optionFieldId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isDisabled) return;

    const newIndex = parseInt(e.target.value, 10);
    setCurrentIndex(newIndex);

    updateFormValue(newIndex);
  };

  return (
    <div className="w-full  px-4 py-6 flex flex-col gap-4">
      <div className="relative  w-full flex items-center">
        <input
          type="range"
          min="0"
          max={totalSteps - 1}
          step="1"
          value={currentIndex}
          aria-labelledby={labelledBy}
          aria-valuetext={visibleOptions[currentIndex]?.optionText ?? undefined}
          aria-disabled={isDisabled}
          onChange={handleChange}
          className={`
    w-full h-3 appearance-none rounded-lg
    bg-gray-200
    accent-blue-600
    disabled:accent-blue-600
    disabled:bg-gray-200
    disabled:opacity-60
    ${isDisabled ? "cursor-not-allowed" : "cursor-pointer hover:bg-gray-300"}
  `}
          style={{ WebkitAppearance: "none" }}
        />
      </div>

      <div className="flex items-start justify-between w-full px-[6px] text-sm font-medium">
        {visibleOptions.map((option, index) => {
          const isSelected = currentIndex === index;
          return (
            <div
              key={option.id}
              className="flex flex-col items-center w-0 justify-start overflow-visible"
            >
              <span
                className={`
                text-center transition-all duration-150
                ${isSelected ? "text-blue-600 font-bold scale-105" : "text-neutral-800"}
              `}
              >
                {/* Edit mode: the labels can be typed over; elsewhere plain text. */}
                <InlineEditableText
                  text={option.optionText ?? ""}
                  testId={LEARNING_HANDLES.QUIZ_SCALE_LABEL}
                  onChange={onLabelChange && ((text) => onLabelChange(index, text))}
                  className="min-w-[2rem] text-center"
                />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
