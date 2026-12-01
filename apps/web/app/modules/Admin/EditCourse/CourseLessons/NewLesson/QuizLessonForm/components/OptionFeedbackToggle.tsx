import { MessageSquareText } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";

import { QUIZ_LESSON_FORM_HANDLES } from "../../../../../../../../e2e/data/curriculum/handles";

type Props = {
  questionIndex: number;
  optionIndex: number;
  isOpen: boolean;
  hasFeedback: boolean;
  onToggle: () => void;
};

const OptionFeedbackToggle = ({
  questionIndex,
  optionIndex,
  isOpen,
  hasFeedback,
  onToggle,
}: Props) => {
  const { t } = useTranslation();
  const label = t("adminCourseView.curriculum.lesson.other.optionFeedback");

  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid={QUIZ_LESSON_FORM_HANDLES.optionFeedbackToggle(questionIndex, optionIndex)}
            aria-label={label}
            aria-expanded={isOpen}
            onClick={onToggle}
            className={cn(
              "relative ml-3 flex size-7 items-center justify-center rounded-lg text-neutral-500 hover:bg-primary-50 hover:text-primary-700",
              { "bg-primary-50 text-primary-700": isOpen },
            )}
          >
            <MessageSquareText className="size-4" />
            {hasFeedback && !isOpen && (
              <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary-700" />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" className="rounded bg-black text-sm text-white shadow-md">
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

export default OptionFeedbackToggle;
