import { Module } from "@nestjs/common";

import { ManagingTenantAdminGuard } from "src/common/guards/managing-tenant-admin.guard";
import { EmailTemplateRenderingModule } from "src/email-templates/email-template-rendering.module";
import { GamificationModule } from "src/gamification/gamification.module";
import { UserModule } from "src/user/user.module";

import { DeadOutboxEventsController } from "./dead-outbox-events/dead-outbox-events.controller";
import { DeadOutboxEventsRepository } from "./dead-outbox-events/dead-outbox-events.repository";
import { DeadOutboxEventsService } from "./dead-outbox-events/dead-outbox-events.service";
import { TenantAccessEndCron } from "./tenant-access-end.cron";
import { TenantAccessController } from "./tenant-access.controller";
import { TenantsController } from "./tenants.controller";
import { TenantsRepository } from "./tenants.repository";
import { TenantsService } from "./tenants.service";

@Module({
  imports: [UserModule, EmailTemplateRenderingModule, GamificationModule],
  controllers: [TenantsController, TenantAccessController, DeadOutboxEventsController],
  providers: [
    TenantsService,
    TenantsRepository,
    ManagingTenantAdminGuard,
    TenantAccessEndCron,
    DeadOutboxEventsService,
    DeadOutboxEventsRepository,
  ],
  exports: [TenantsService],
})
export class TenantsModule {}
