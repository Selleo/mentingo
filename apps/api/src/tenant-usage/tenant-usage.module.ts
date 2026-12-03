import { Module } from "@nestjs/common";

import { TenantUsageRepository } from "./tenant-usage.repository";
import { TenantUsageService } from "./tenant-usage.service";

/** Counts each organization's usage for the integration API; nothing in the Mentingo UI shows it. */
@Module({
  providers: [TenantUsageService, TenantUsageRepository],
  exports: [TenantUsageService],
})
export class TenantUsageModule {}
