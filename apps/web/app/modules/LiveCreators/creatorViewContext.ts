import { createContext, useContext } from "react";

import type { CreatorNames } from "./creatorChangeDetails";
import type { LiveCreatorItem } from "./liveCreator.types";

/** Saved values by item id. A missing id means the item does not exist outside the draft. */
export type CreatorOriginals = Map<string, Record<string, unknown>>;

export type CreatorSubject = { id: string; label: string };

export type CreatorView = {
  /** Matters on small screens only, where the panel covers the page. */
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  /** Item the author asked to see. The nonce lets the same item be requested twice. */
  focus?: { id: string; nonce: number };
  focusItem: (id: string) => void;
  /** The change the author looked at last. */
  currentId?: string;
  clearFocus: () => void;
  /** Item the next instruction is about. */
  subject?: CreatorSubject;
  askAbout: (subject: CreatorSubject | undefined) => void;
  /** A change to one element asked for in the draft, for the conversation to send. */
  request?: { about: CreatorSubject; text: string; nonce: number };
  requestChange: (about: CreatorSubject, text: string) => void;
  /** Whether the draft scrolls along with the element AI is writing. */
  following: boolean;
  setFollowing: (following: boolean) => void;
  /** Items the draft changes, in reading order. */
  changes: LiveCreatorItem[];
  /** Text placed in the composer from outside the conversation, for example a correction request. */
  suggestion?: { text: string; nonce: number };
  suggestInstruction: (text: string) => void;
  originals: CreatorOriginals;
  isNew: (item: LiveCreatorItem) => boolean;
};

const ignore = () => undefined;

export const CreatorViewContext = createContext<CreatorView>({
  panelOpen: false,
  setPanelOpen: ignore,
  focusItem: ignore,
  clearFocus: ignore,
  askAbout: ignore,
  following: true,
  setFollowing: ignore,
  changes: [],
  suggestInstruction: ignore,
  requestChange: ignore,
  originals: new Map(),
  isNew: (item) => !item.baseRevision,
});

export const useCreatorView = () => useContext(CreatorViewContext);

const nameless = () => undefined;

export const CreatorNamesContext = createContext<CreatorNames>({
  category: nameless,
  competency: nameless,
  course: nameless,
  person: nameless,
  template: nameless,
  conditionField: nameless,
  recipient: nameless,
  text: (value) => value,
});
