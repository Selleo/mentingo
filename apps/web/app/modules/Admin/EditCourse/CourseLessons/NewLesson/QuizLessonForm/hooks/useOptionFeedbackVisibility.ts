import { useCallback, useState } from "react";

import type { QuestionOption } from "../QuizLessonForm.types";

export const useOptionFeedbackVisibility = (options: QuestionOption[] | undefined) => {
  const [openOptionIds, setOpenOptionIds] = useState(
    () =>
      new Set(
        (options ?? []).filter(({ feedback }) => feedback).map(({ sortableId }) => sortableId),
      ),
  );

  const isOptionFeedbackOpen = useCallback(
    (option: QuestionOption) => openOptionIds.has(option.sortableId),
    [openOptionIds],
  );

  const toggleOptionFeedback = useCallback((option: QuestionOption) => {
    setOpenOptionIds((currentIds) => {
      const nextIds = new Set(currentIds);

      if (nextIds.has(option.sortableId)) nextIds.delete(option.sortableId);
      else nextIds.add(option.sortableId);

      return nextIds;
    });
  }, []);

  return { isOptionFeedbackOpen, toggleOptionFeedback };
};
