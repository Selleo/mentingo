export const SAVE_STATUS = {
  IDLE: "idle",
  DIRTY: "dirty",
  SAVING: "saving",
  SAVED: "saved",
  ERROR: "error",
  CONFLICT: "conflict",
  INVALIDATED: "invalidated",
} as const;

export type SaveStatus = (typeof SAVE_STATUS)[keyof typeof SAVE_STATUS];

export const SAVE_RESULT_KIND = {
  SAVED: "saved",
  CHANGED: "changed",
  INVALIDATED: "invalidated",
} as const;

export type SaveResult<Document> =
  | { kind: typeof SAVE_RESULT_KIND.SAVED; document: Document }
  | {
      kind: typeof SAVE_RESULT_KIND.CHANGED;
      document: Document;
      remap?: (value: Document) => Document;
    }
  | { kind: typeof SAVE_RESULT_KIND.INVALIDATED };

export type EditableDocumentOptions<Document> = {
  initial: Document;
  fields: readonly (keyof Document)[];
  save: (base: Document, changes: Partial<Document>) => Promise<SaveResult<Document>>;
  valid?: (value: Document) => boolean;
  equal?: (left: Document[keyof Document], right: Document[keyof Document]) => boolean;
  onReplace?: (value: Document) => void;
  onChange?: (base: Document, draft: Document | null) => void;
};
