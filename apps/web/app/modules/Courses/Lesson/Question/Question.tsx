import { match } from "ts-pattern";

import { useIsQuizEditMode } from "~/modules/Courses/Lesson/QuizEditMode";

import { BriefResponse } from "./BriefResponse";
import { DetailedResponse } from "./DetailedResponse";
import { EditableAnswerList, getAnswerKind } from "./EditableAnswerList";
import { EditableFillInTheBlanks } from "./EditableFillInTheBlanks";
import { EditableQuestionPhoto } from "./EditableQuestionPhoto";
import { FillInTheBlanksDnd } from "./FillInTheBlanks/dnd/FillInTheBlanksDnd";
import { FillInTheBlanks } from "./FillInTheBlanks/FillInTheBlanks";
import { Matching } from "./Matching";
import { MultipleChoice } from "./MultipleChoice";
import { PhotoQuestionMultipleChoice } from "./PhotoQuestionMultipleChoice";
import { PhotoQuestionSingleChoice } from "./PhotoQuestionSingleChoice";
import { QuestionCard } from "./QuestionCard";
import { ScaleQuestion } from "./ScaleQuestion/ScaleQuestion";
import { SingleChoice } from "./SingleChoice/SingleChoice";
import { TrueOrFalse } from "./TrueOrFalse";

import type { QuizQuestion } from "./types";

type QuestionProps = {
  question: QuizQuestion;
  isSubmitted?: boolean;
  isCompleted: boolean;
  lessonId: string;
};

export const Question = ({ question, isCompleted, lessonId }: QuestionProps) => {
  const isQuizEditMode = useIsQuizEditMode();
  if (!lessonId) throw new Error("Lesson ID not found");

  // Quiz edit mode: questions with answers to pick show an answer editor instead.
  const answerKind = getAnswerKind(question.type);
  if (isQuizEditMode && answerKind) {
    const isPhotoQuestion =
      question.type === "photo_question_single_choice" ||
      question.type === "photo_question_multiple_choice";

    return (
      <QuestionCard
        title={question.title}
        questionNumber={question.displayOrder}
        questionType={match(answerKind)
          .with("single", () => "singleChoice" as const)
          .with("multiple", () => "multipleChoice" as const)
          .with("trueOrFalse", () => "trueOrFalseQuestion" as const)
          .with("matching", () => "matching" as const)
          .exhaustive()}
        questionId={question.id}
        hasAnswerFeedback
      >
        {isPhotoQuestion && <EditableQuestionPhoto initialSrc={question.photoS3Key} />}
        <EditableAnswerList question={question} kind={answerKind} />
      </QuestionCard>
    );
  }

  const isFillInTheBlanks =
    question.type === "fill_in_the_blanks_text" || question.type === "fill_in_the_blanks_dnd";
  if (isQuizEditMode && isFillInTheBlanks) {
    return (
      <QuestionCard
        title={question.title}
        questionNumber={question.displayOrder}
        questionType="fillInTheBlanks"
        questionId={question.id}
      >
        <EditableFillInTheBlanks question={question} />
      </QuestionCard>
    );
  }

  const isTrueOrFalse = question.type === "true_or_false";
  const isSingleQuestion = question.type === "single_choice";
  const isMultiQuestion = question.type === "multiple_choice";
  const isPhotoQuestionSingleChoice = question.type === "photo_question_single_choice";
  const isPhotoQuestionMultipleChoice = question.type === "photo_question_multiple_choice";
  const isBriefResponse = question.type === "brief_response";
  const isDetailedResponse = question.type === "detailed_response";
  const isTextFillInTheBlanks = question.type === "fill_in_the_blanks_text";
  const isDraggableFillInTheBlanks = question.type === "fill_in_the_blanks_dnd";
  const isScaleQuestion = question.type === "scale_1_5";
  const isMatching = question.type === "matching";

  switch (true) {
    case isBriefResponse:
      return <BriefResponse question={question} isCompleted={isCompleted} />;

    case isDetailedResponse:
      return <DetailedResponse question={question} isCompleted={isCompleted} />;

    case isTextFillInTheBlanks:
      return <FillInTheBlanks question={question} isCompleted={isCompleted} />;

    case isDraggableFillInTheBlanks:
      return <FillInTheBlanksDnd question={question} isCompleted={isCompleted} />;

    case isSingleQuestion:
      return <SingleChoice question={question} isCompleted={isCompleted} />;

    case isMultiQuestion:
      return <MultipleChoice question={question} isCompleted={isCompleted} />;

    case isPhotoQuestionSingleChoice:
      return <PhotoQuestionSingleChoice question={question} isCompleted={isCompleted} />;

    case isPhotoQuestionMultipleChoice:
      return <PhotoQuestionMultipleChoice question={question} isCompleted={isCompleted} />;

    case isTrueOrFalse:
      return <TrueOrFalse question={question} isCompleted={isCompleted} />;

    case isScaleQuestion:
      return <ScaleQuestion question={question} isCompleted={isCompleted} />;

    case isMatching:
      return <Matching question={question} isCompleted={isCompleted} />;

    default:
      return null;
  }
};
