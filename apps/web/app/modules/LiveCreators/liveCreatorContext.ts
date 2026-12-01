import { createContext, useContext } from "react";

import type { DraftEdit, LiveCreatorSnapshot } from "./liveCreator.types";

export const LiveCreatorContext = createContext<{
  snapshot: LiveCreatorSnapshot;
  editing: boolean;
  editFailed: boolean;
  activeItemId?: string;
  edit: (edit: DraftEdit) => Promise<void>;
} | null>(null);

export const useLiveCreator = () => useContext(LiveCreatorContext);
