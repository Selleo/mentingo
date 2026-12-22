import type { ReactNode } from "react";

export type SelectionFloatProps = {
  /** Top of the selection's first line, in the lesson container's coordinates. */
  top: number;
  /** Where the float would like its centre, in the lesson container's coordinates. */
  left: number;
  containerWidth: number;
  children: ReactNode;
};

export type LessonNoteCommentPopoverProps = Omit<SelectionFloatProps, "children"> & {
  onSubmit: (comment: string) => void;
  onClose: () => void;
  /** Replaces the default "what to change" hint, e.g. to describe an image. */
  placeholder?: string;
};
