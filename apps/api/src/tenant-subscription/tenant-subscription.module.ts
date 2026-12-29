import { Module } from "@nestjs/common";

import { UserModule } from "src/user/user.module";

import { SubscriptionBillingClient } from "./subscription-billing.client";
import { TenantSubscriptionController } from "./tenant-subscription.controller";
import { TenantSubscriptionService } from "./tenant-subscription.service";

@Module({
  imports: [UserModule],
  controllers: [TenantSubscriptionController],
  providers: [SubscriptionBillingClient, TenantSubscriptionService],
})
export class TenantSubscriptionModule {}
