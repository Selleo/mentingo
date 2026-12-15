import { LESSON_TYPES } from "@repo/shared";
import { Archive, CircleHelp, Code, ListVideo, Sparkles, Users } from "lucide-react";

import { cn } from "~/lib/utils";

import type { LessonTypes } from "@repo/shared";
import type { LucideIcon } from "lucide-react";

// Line icons of one family and stroke width for the lesson rows of the chapter list. The shared
// LessonTypeIcon mixes filled and outlined SVGs, which look uneven next to each other in a column.
const LESSON_TYPE_LINE_ICONS = {
  [LESSON_TYPES.CONTENT]: ListVideo,
  [LESSON_TYPES.QUIZ]: CircleHelp,
  [LESSON_TYPES.AI_MENTOR]: Sparkles,
  [LESSON_TYPES.EMBED]: Code,
  [LESSON_TYPES.SCORM]: Archive,
  [LESSON_TYPES.LIVE_TRAINING]: Users,
} as const satisfies Record<LessonTypes, LucideIcon>;

type LessonTypeLineIconProps = {
  type: LessonTypes;
  className?: string;
};

export const LessonTypeLineIcon = ({ type, className }: LessonTypeLineIconProps) => {
  const TypeIcon = LESSON_TYPE_LINE_ICONS[type];

  return <TypeIcon aria-hidden strokeWidth={1.75} className={cn("size-mds-icon-md", className)} />;
};
