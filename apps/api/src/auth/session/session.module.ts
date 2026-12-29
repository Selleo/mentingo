import { Global, Module } from "@nestjs/common";

import { MfaRepository } from "./mfa.repository";
import { SessionService } from "./session.service";
import { UserLimitEnforcementRepository } from "./user-limit-enforcement.repository";

@Global()
@Module({
  providers: [MfaRepository, UserLimitEnforcementRepository, SessionService],
  exports: [SessionService],
})
export class SessionModule {}
