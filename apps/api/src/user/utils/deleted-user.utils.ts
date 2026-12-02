import { DELETED_USER_EMAIL_DOMAIN, DELETED_USER_NAME } from "src/user/user.constants";

import type { UUIDType } from "src/common";
import type { AnonymizedUserIdentity } from "src/user/types/user-persistence.types";

/** The email keeps the start of the id, so the anonymized address stays unique. */
export function buildAnonymizedUserIdentity(userId: UUIDType): AnonymizedUserIdentity {
  const [idPrefix] = userId.split("-");

  return {
    email: `deleted_${idPrefix}@${DELETED_USER_EMAIL_DOMAIN}`,
    firstName: DELETED_USER_NAME,
    lastName: DELETED_USER_NAME,
  };
}
