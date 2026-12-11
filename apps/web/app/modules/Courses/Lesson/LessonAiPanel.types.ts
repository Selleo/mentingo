export type LessonAiNoteCardProps = {
  /** The noted text, or a label for a whole-lesson request. */
  quote: string;
  comment: string;
  /** Version of the proposal in the lesson, or null while there is none. */
  proposalVersion: number | null;
  /** AI is working on it right now. */
  isWriting: boolean;
  onShow: () => void;
  onRemove: () => void;
};
