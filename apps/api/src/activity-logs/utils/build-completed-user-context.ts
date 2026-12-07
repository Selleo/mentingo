import { match } from "ts-pattern";

import type { UUIDType } from "src/common";
import type { ActorUserType } from "src/common/types/actor-user.type";

/** Names the learner who completed the content when someone else's change completed it for them. */
export const buildCompletedUserContext = (completedUserId: UUIDType, actor: ActorUserType) =>
  match(completedUserId === actor.userId)
    .with(true, () => null)
    .with(false, () => ({ completedUserId }))
    .exhaustive();
