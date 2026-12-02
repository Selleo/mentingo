import { Controller, Get } from "@nestjs/common";
import { Validate } from "nestjs-typebox";

import { BaseResponse, baseResponse } from "src/common";
import { AllowPasswordChangeRequired } from "src/common/decorators/allow-password-change-required.decorator";
import { Public } from "src/common/decorators/public.decorator";

import { tenantAccessEndedPageResponseSchema } from "./schemas/tenant.schema";
import { TenantsService } from "./tenants.service";

import type { TenantAccessEndedPageResponse } from "./types";

@Controller("tenant-access")
export class TenantAccessController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get("ended-page")
  @Public()
  @AllowPasswordChangeRequired()
  @Validate({ response: baseResponse(tenantAccessEndedPageResponseSchema) })
  async getEndedPage(): Promise<BaseResponse<TenantAccessEndedPageResponse>> {
    return new BaseResponse({
      url: await this.tenantsService.getCurrentTenantAccessEndedPageUrl(),
    });
  }
}
