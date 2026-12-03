import type { SupportedLanguages } from "@repo/shared";
import type { NewsActivityLogSnapshot } from "src/activity-logs/types";
import type { UUIDType } from "src/common";
import type { ActorUserType } from "src/common/types/actor-user.type";

export const NEWS_UPDATE_ACTIONS = {
  UPDATE: "update",
  ADD_LANGUAGE: "add_language",
  REMOVE_LANGUAGE: "remove_language",
} as const;

export type NewsUpdateAction = (typeof NEWS_UPDATE_ACTIONS)[keyof typeof NEWS_UPDATE_ACTIONS];

type NewsUpdateData = {
  newsId: UUIDType;
  actor: ActorUserType;
  previousNewsData: NewsActivityLogSnapshot;
  updatedNewsData: NewsActivityLogSnapshot;
  language?: SupportedLanguages;
  action?: NewsUpdateAction;
};

export class UpdateNewsEvent {
  constructor(public readonly newsUpdateData: NewsUpdateData) {}
}
