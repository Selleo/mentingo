import Viewer from "~/components/RichText/Viever";

import { LEARNING_HANDLES } from "../../../../../e2e/data/learning/handles";

type QuestionAnswerFeedbackProps = {
  questionId: string;
  feedback: string | null | undefined;
};

export const QuestionAnswerFeedback = ({ questionId, feedback }: QuestionAnswerFeedbackProps) => {
  if (!feedback) return null;

  return (
    <div
      data-testid={LEARNING_HANDLES.questionAnswerFeedback(questionId)}
      className="rounded-lg border border-neutral-200 bg-neutral-50 p-4"
    >
      <Viewer content={feedback} style="prose" />
    </div>
  );
};
