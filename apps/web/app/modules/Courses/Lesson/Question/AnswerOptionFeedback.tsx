import { LEARNING_HANDLES } from "../../../../../e2e/data/learning/handles";

type AnswerOptionFeedbackProps = {
  optionId: string;
  feedback: string | null | undefined;
};

export const AnswerOptionFeedback = ({ optionId, feedback }: AnswerOptionFeedbackProps) => {
  if (!feedback) return null;

  return (
    <p
      data-testid={LEARNING_HANDLES.quizOptionFeedback(optionId)}
      className="body-sm whitespace-pre-wrap break-words px-4 text-neutral-800"
    >
      {feedback}
    </p>
  );
};
