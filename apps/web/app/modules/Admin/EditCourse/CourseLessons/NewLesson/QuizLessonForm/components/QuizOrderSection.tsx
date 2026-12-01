import { ASSESSMENT_ORDER_MODES, type AssessmentOrderMode } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { FormField, FormItem } from "~/components/ui/form";
import { Switch } from "~/components/ui/switch";

import { QUIZ_LESSON_FORM_HANDLES } from "../../../../../../../../e2e/data/curriculum/handles";

import { InfoTooltip } from "./InfoTooltip";

import type { QuizLessonFormValues } from "../validators/quizLessonFormSchema";
import type { UseFormReturn } from "react-hook-form";

type OrderModeFieldName = "questionOrderMode" | "answerOptionOrderMode";

type OrderModeSwitch = {
  name: OrderModeFieldName;
  labelKey: string;
  tooltipKey: string;
  testId: string;
};

const ORDER_MODE_SWITCHES: OrderModeSwitch[] = [
  {
    name: "questionOrderMode",
    labelKey: "adminCourseView.curriculum.lesson.settings.questionOrderRandom",
    tooltipKey: "adminCourseView.curriculum.lesson.tooltip.questionOrderRandom",
    testId: QUIZ_LESSON_FORM_HANDLES.QUESTION_ORDER_RANDOM_SWITCH,
  },
  {
    name: "answerOptionOrderMode",
    labelKey: "adminCourseView.curriculum.lesson.settings.answerOptionOrderRandom",
    tooltipKey: "adminCourseView.curriculum.lesson.tooltip.answerOptionOrderRandom",
    testId: QUIZ_LESSON_FORM_HANDLES.ANSWER_OPTION_ORDER_RANDOM_SWITCH,
  },
];

const toOrderMode = (isRandom: boolean): AssessmentOrderMode =>
  match(isRandom)
    .with(true, () => ASSESSMENT_ORDER_MODES.RANDOM)
    .with(false, () => ASSESSMENT_ORDER_MODES.AUTHOR_ORDER)
    .exhaustive();

type Props = {
  form: UseFormReturn<QuizLessonFormValues>;
  isStructureLocked: boolean;
};

const QuizOrderSection = ({ form, isStructureLocked }: Props) => {
  const { t } = useTranslation();

  return (
    <div className="mx-l grid max-w-md grid-cols-1 gap-3 px-4 pt-4">
      {ORDER_MODE_SWITCHES.map(({ name, labelKey, tooltipKey, testId }) => (
        <FormField
          key={name}
          control={form.control}
          name={name}
          render={({ field }) => (
            <FormItem className="flex-row items-center gap-x-2 space-y-0">
              <label className="body-base-md flex items-center gap-2 text-sm">
                <Switch
                  data-testid={testId}
                  checked={field.value === ASSESSMENT_ORDER_MODES.RANDOM}
                  disabled={isStructureLocked}
                  onCheckedChange={(checked) => field.onChange(toOrderMode(checked))}
                />
                {t(labelKey)}
              </label>
              <InfoTooltip message={t(tooltipKey)} iconClassName="text-sm" />
            </FormItem>
          )}
        />
      ))}
    </div>
  );
};

export default QuizOrderSection;
