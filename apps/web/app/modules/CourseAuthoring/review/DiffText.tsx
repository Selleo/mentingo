import { cn } from "~/lib/utils";

import { diffWords } from "./contentDiff";
import { WORD_DIFF_TYPE } from "./curriculumReview.constants";

export const ADDED_WORDS_CLASS_NAME = "rounded-sm bg-success-100 px-0.5 text-success-900";
export const REMOVED_WORDS_CLASS_NAME = "rounded-sm bg-error-50 px-0.5 text-error-700 line-through";

export const DiffText = ({ before, after }: { before: string; after: string }) => (
  <>
    {diffWords(before, after).map((part, index) => (
      <span
        key={index}
        className={cn({
          [ADDED_WORDS_CLASS_NAME]: part.type === WORD_DIFF_TYPE.ADDED,
          [REMOVED_WORDS_CLASS_NAME]: part.type === WORD_DIFF_TYPE.REMOVED,
        })}
      >
        {part.text}
      </span>
    ))}
  </>
);
