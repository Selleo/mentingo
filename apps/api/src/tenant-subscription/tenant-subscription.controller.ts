import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import {
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { PERMISSIONS } from "@repo/shared";
import { Validate } from "nestjs-typebox";

import { baseResponse, BaseResponse, UUIDSchema, type UUIDType } from "src/common";
import { RequirePermission } from "src/common/decorators/require-permission.decorator";
import { CurrentUser } from "src/common/decorators/user.decorator";
import { PermissionsGuard } from "src/common/guards/permissions.guard";
import { CurrentUserType } from "src/common/types/current-user.type";

import {
  cancelSubscriptionSchema,
  changedSubscriptionSchema,
  changeSubscriptionSchema,
  companyDetailsSchema,
  openPaymentPageSchema,
  paymentPageSchema,
  startSubscriptionCheckoutSchema,
  subscriptionChangeQuoteSchema,
  subscriptionChangeSelectionSchema,
  subscriptionCheckoutSchema,
  subscriptionOrderSchema,
  subscriptionQuoteSchema,
  subscriptionSelectionSchema,
  tenantSubscriptionSchema,
  type CancelSubscriptionBody,
  type ChangedSubscriptionResponse,
  type ChangeSubscriptionBody,
  type CompanyDetailsBody,
  type OpenPaymentPageBody,
  type PaymentPageResponse,
  type StartSubscriptionCheckoutBody,
  type SubscriptionChangeQuoteResponse,
  type SubscriptionChangeSelectionBody,
  type SubscriptionCheckoutResponse,
  type SubscriptionOrderResponse,
  type SubscriptionQuoteResponse,
  type SubscriptionSelectionBody,
  type TenantSubscriptionResponse,
} from "./schemas/tenant-subscription.schema";
import { TenantSubscriptionService } from "./tenant-subscription.service";

@ApiTags("Tenant Subscription")
@ApiUnauthorizedResponse({ description: "Authentication required." })
@ApiForbiddenResponse({ description: "Subscription management permission required." })
@Controller("tenant-subscription")
@UseGuards(PermissionsGuard)
export class TenantSubscriptionController {
  constructor(private readonly tenantSubscriptionService: TenantSubscriptionService) {}

  @Get()
  @RequirePermission(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({
    summary: "Get the tenant's Mentingo subscription, or null when it is not managed online",
  })
  @Validate({ response: baseResponse(tenantSubscriptionSchema) })
  async getTenantSubscription(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<TenantSubscriptionResponse>> {
    return new BaseResponse(await this.tenantSubscriptionService.getSubscription(currentUser));
  }

  @Put("company-details")
  @RequirePermission(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({
    summary: "Save the company details that Mentingo checks before the first payment",
  })
  @Validate({
    request: [{ type: "body", schema: companyDetailsSchema }],
    response: baseResponse(tenantSubscriptionSchema),
  })
  async saveCompanyDetails(
    @Body() companyDetails: CompanyDetailsBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<TenantSubscriptionResponse>> {
    return new BaseResponse(
      await this.tenantSubscriptionService.saveCompanyDetails(companyDetails, currentUser),
    );
  }

  @Post("quote")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({ summary: "Get the price of the selected seats and plugins" })
  @Validate({
    request: [{ type: "body", schema: subscriptionSelectionSchema }],
    response: baseResponse(subscriptionQuoteSchema),
  })
  async getSubscriptionQuote(
    @Body() selection: SubscriptionSelectionBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<SubscriptionQuoteResponse>> {
    return new BaseResponse(await this.tenantSubscriptionService.getQuote(selection, currentUser));
  }

  @Post("checkout")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({ summary: "Open the payment page for the confirmed order" })
  @Validate({
    request: [{ type: "body", schema: startSubscriptionCheckoutSchema }],
    response: baseResponse(subscriptionCheckoutSchema),
  })
  async startSubscriptionCheckout(
    @Body() order: StartSubscriptionCheckoutBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<SubscriptionCheckoutResponse>> {
    return new BaseResponse(await this.tenantSubscriptionService.startCheckout(order, currentUser));
  }

  @Get("orders/:orderId")
  @RequirePermission(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({ summary: "Get whether an order was paid and applied" })
  @Validate({
    request: [{ type: "param", name: "orderId", schema: UUIDSchema }],
    response: baseResponse(subscriptionOrderSchema),
  })
  async getSubscriptionOrder(
    @Param("orderId") orderId: UUIDType,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<SubscriptionOrderResponse>> {
    return new BaseResponse(await this.tenantSubscriptionService.getOrder(orderId, currentUser));
  }

  @Post("change-quote")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({ summary: "Get what a change costs now and from the next renewal" })
  @Validate({
    request: [{ type: "body", schema: subscriptionChangeSelectionSchema }],
    response: baseResponse(subscriptionChangeQuoteSchema),
  })
  async getSubscriptionChangeQuote(
    @Body() selection: SubscriptionChangeSelectionBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<SubscriptionChangeQuoteResponse>> {
    return new BaseResponse(
      await this.tenantSubscriptionService.getChangeQuote(selection, currentUser),
    );
  }

  @Post("change")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({ summary: "Change seats, plugins or the payment interval" })
  @Validate({
    request: [{ type: "body", schema: changeSubscriptionSchema }],
    response: baseResponse(changedSubscriptionSchema),
  })
  async changeSubscription(
    @Body() change: ChangeSubscriptionBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<ChangedSubscriptionResponse>> {
    return new BaseResponse(
      await this.tenantSubscriptionService.changeSubscription(change, currentUser),
    );
  }

  @Post("cancel")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({ summary: "Cancel the subscription on the terms the administrator confirmed" })
  @Validate({
    request: [{ type: "body", schema: cancelSubscriptionSchema }],
    response: baseResponse(tenantSubscriptionSchema),
  })
  async cancelSubscription(
    @Body() confirmed: CancelSubscriptionBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<TenantSubscriptionResponse>> {
    return new BaseResponse(
      await this.tenantSubscriptionService.cancelSubscription(confirmed, currentUser),
    );
  }

  @Post("resume")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({ summary: "Take a cancellation back before the paid period ends" })
  @Validate({ response: baseResponse(tenantSubscriptionSchema) })
  async resumeSubscription(
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<TenantSubscriptionResponse>> {
    return new BaseResponse(await this.tenantSubscriptionService.resumeSubscription(currentUser));
  }

  @Post("payment-page")
  @HttpCode(HttpStatus.OK)
  @RequirePermission(PERMISSIONS.SUBSCRIPTION_MANAGE)
  @ApiOperation({ summary: "Get the page to pay an overdue amount or change the payment method" })
  @Validate({
    request: [{ type: "body", schema: openPaymentPageSchema }],
    response: baseResponse(paymentPageSchema),
  })
  async openSubscriptionPaymentPage(
    @Body() request: OpenPaymentPageBody,
    @CurrentUser() currentUser: CurrentUserType,
  ): Promise<BaseResponse<PaymentPageResponse>> {
    return new BaseResponse(
      await this.tenantSubscriptionService.getPaymentPage(request, currentUser),
    );
  }
}
