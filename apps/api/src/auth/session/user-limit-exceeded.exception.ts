import { ForbiddenException } from "@nestjs/common";
import { AUTH_ERROR_KEYS } from "@repo/shared";

export class UserLimitExceededException extends ForbiddenException {
  constructor() {
    super(AUTH_ERROR_KEYS.USER_LIMIT_EXCEEDED);
  }
}
