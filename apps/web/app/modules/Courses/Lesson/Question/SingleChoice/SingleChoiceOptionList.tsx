import { AnswerOptionFeedback } from "../AnswerOptionFeedback";

import { SingleSelect } from "./SingleSelect";
import { getOptionConfig } from "./utils";

import type { QuizQuestionOption } from "../types";

type SingleChoiceOptionListProps = {
  options: QuizQuestionOption[];
  questionId: string;
  isPreviewMode: boolean;
  isCompleted: boolean;
  withPicture?: boolean;
};

export const SingleChoiceOptionList = ({
  options,
  questionId,
  isPreviewMode,
  isCompleted,
  withPicture = false,
}: SingleChoiceOptionListProps) => (
  <>
    {options.map((option) => (
      <div key={option.id} className="flex flex-col gap-1">
        <SingleSelect
          answer={option.optionText}
          answerId={option.id}
          questionId={questionId}
          isCompleted={isCompleted}
          optionFieldId={withPicture ? "photoQuestionSingleChoice" : "singleAnswerQuestions"}
          {...getOptionConfig(option, isPreviewMode)}
        />
        <AnswerOptionFeedback optionId={option.id} feedback={option.feedback} />
      </div>
    ))}
  </>
);
