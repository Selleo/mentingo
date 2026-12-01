import { Heading1, Heading2, Heading3, Heading4, Video } from "lucide-react";

import type { LucideIcon } from "lucide-react";

export const INSERTABLE_BLOCK_TYPES = {
  HEADING_1: "heading-1",
  HEADING_2: "heading-2",
  HEADING_3: "heading-3",
  HEADING_4: "heading-4",
  VIDEO: "video",
} as const;

export type InsertableBlockType =
  (typeof INSERTABLE_BLOCK_TYPES)[keyof typeof INSERTABLE_BLOCK_TYPES];

export type HeadingLevel = 1 | 2 | 3 | 4;

type InsertableBlockOption = {
  type: InsertableBlockType;
  labelKey: string;
  Icon: LucideIcon;
  headingLevel?: HeadingLevel;
};

/** Blocks offered by the "+" between blocks, in menu order. */
export const INSERTABLE_BLOCK_OPTIONS: InsertableBlockOption[] = [
  {
    type: INSERTABLE_BLOCK_TYPES.HEADING_1,
    labelKey: "studentLessonView.editMode.blocks.heading1",
    Icon: Heading1,
    headingLevel: 1,
  },
  {
    type: INSERTABLE_BLOCK_TYPES.HEADING_2,
    labelKey: "studentLessonView.editMode.blocks.heading2",
    Icon: Heading2,
    headingLevel: 2,
  },
  {
    type: INSERTABLE_BLOCK_TYPES.HEADING_3,
    labelKey: "studentLessonView.editMode.blocks.heading3",
    Icon: Heading3,
    headingLevel: 3,
  },
  {
    type: INSERTABLE_BLOCK_TYPES.HEADING_4,
    labelKey: "studentLessonView.editMode.blocks.heading4",
    Icon: Heading4,
    headingLevel: 4,
  },
  {
    type: INSERTABLE_BLOCK_TYPES.VIDEO,
    labelKey: "studentLessonView.editMode.blocks.video",
    Icon: Video,
  },
];
