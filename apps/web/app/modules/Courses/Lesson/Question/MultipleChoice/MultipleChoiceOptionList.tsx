import { MultiSelect } from "~/modules/Courses/Lesson/Question/MultipleChoice/MultiSelect";

import { AnswerOptionFeedback } from "../AnswerOptionFeedback";

import { getOptionConfig } from "./utils";

import type { QuizQuestionOption } from "../types";

type MultipleChoiceQuestionListProps = {
  options: QuizQuestionOption[];
  questionId: string;
  isPreviewMode: boolean;
  isCompleted: boolean;
  withPicture?: boolean;
};

export const MultipleChoiceOptionList = ({
  options,
  questionId,
  isPreviewMode,
  isCompleted,
  withPicture = false,
}: MultipleChoiceQuestionListProps) => (
  <>
    {options.map((option) => (
      <div key={option.id} className="flex flex-col gap-1">
        <MultiSelect
          answer={option.optionText}
          answerId={option.id}
          questionId={questionId}
          isCompleted={isCompleted}
          isStudentAnswer={Boolean(option.isStudentAnswer)}
          optionFieldId={withPicture ? "photoQuestionMultipleChoice" : "multiAnswerQuestions"}
          {...getOptionConfig(option, isPreviewMode)}
        />
        <AnswerOptionFeedback optionId={option.id} feedback={option.feedback} />
      </div>
    ))}
  </>
);
