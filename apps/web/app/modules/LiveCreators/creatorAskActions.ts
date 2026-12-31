import {
  BriefcaseBusiness,
  Eye,
  ListPlus,
  Heading,
  Layers,
  Lightbulb,
  ListChecks,
  MessageCircleQuestion,
  Shrink,
  Smile,
  SpellCheck,
  Tag,
  TextCursorInput,
} from "lucide-react";

import type { LiveCreatorItem } from "./liveCreator.types";
import type { LucideIcon } from "lucide-react";

const ACTION_ICONS = {
  shorten: Shrink,
  friendly: Smile,
  formal: BriefcaseBusiness,
  subjectLine: Heading,
  proofread: SpellCheck,
  explain: MessageCircleQuestion,
  improve: Lightbulb,
  rename: Tag,
  describe: TextCursorInput,
  observable: Eye,
  addLevel: Layers,
  addCompetencies: ListPlus,
  checkLevels: ListChecks,
} satisfies Record<string, LucideIcon>;

export type CreatorAskAction = keyof typeof ACTION_ICONS;

const ACTIONS: Record<LiveCreatorItem["kind"], CreatorAskAction[]> = {
  emailTemplate: ["shorten", "friendly", "formal", "subjectLine", "proofread"],
  step: ["explain", "improve"],
  automation: ["rename", "describe", "explain"],
  category: ["rename"],
  competency: ["observable", "addLevel", "shorten"],
  profile: ["addCompetencies", "checkLevels", "describe"],
  settings: ["explain"],
};

/** Requests that make sense for one element. An element AI removes offers none. */
export const creatorAskActions = (kind?: LiveCreatorItem["kind"], item?: LiveCreatorItem) =>
  !kind || item?.operation === "delete"
    ? []
    : ACTIONS[kind].map((id) => ({ id, icon: ACTION_ICONS[id] }));
