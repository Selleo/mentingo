import { ForbiddenException, Injectable, ServiceUnavailableException } from "@nestjs/common";

import { UserLimitRepository } from "src/user/repositories/user-limit.repository";

import {
  changedSubscriptionSchema,
  paymentPageSchema,
  subscriptionBillingSchema,
  subscriptionChangeQuoteSchema,
  subscriptionCheckoutSchema,
  subscriptionOrderSchema,
  subscriptionQuoteSchema,
} from "./schemas/tenant-subscription.schema";
import { SubscriptionBillingClient } from "./subscription-billing.client";
import {
  SUBSCRIPTION_BILLING_ACTIONS,
  TENANT_SUBSCRIPTION_ERRORS,
} from "./tenant-subscription.constants";

import type {
  CancelSubscriptionBody,
  ChangedSubscriptionResponse,
  ChangeSubscriptionBody,
  CompanyDetailsBody,
  OpenPaymentPageBody,
  PaymentPageResponse,
  StartSubscriptionCheckoutBody,
  SubscriptionBilling,
  SubscriptionChangeQuoteResponse,
  SubscriptionChangeSelectionBody,
  SubscriptionCheckoutResponse,
  SubscriptionOrderResponse,
  SubscriptionQuoteResponse,
  SubscriptionSelectionBody,
  TenantSubscriptionResponse,
} from "./schemas/tenant-subscription.schema";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

/** Prices, payments and paid access are decided in Mission Control; nothing is granted here. */
@Injectable()
export class TenantSubscriptionService {
  constructor(
    private readonly subscriptionBillingClient: SubscriptionBillingClient,
    private readonly userLimitRepository: UserLimitRepository,
  ) {}

  /** Returns null when the tenant cannot manage its subscription here, for example when billed by hand. */
  async getSubscription({ tenantId }: CurrentUserType): Promise<TenantSubscriptionResponse> {
    const billing = await this.subscriptionBillingClient.requestBilling(
      tenantId,
      SUBSCRIPTION_BILLING_ACTIONS.OVERVIEW,
      subscriptionBillingSchema,
    );

    return this.withActiveUsersCount(tenantId, billing);
  }

  async saveCompanyDetails(
    companyDetails: CompanyDetailsBody,
    currentUser: CurrentUserType,
  ): Promise<TenantSubscriptionResponse> {
    this.assertNotInSupportMode(currentUser);

    const billing = await this.subscriptionBillingClient.requestBilling(
      currentUser.tenantId,
      SUBSCRIPTION_BILLING_ACTIONS.ACCOUNT,
      subscriptionBillingSchema,
      { account: companyDetails, customer: this.toCustomer(currentUser) },
    );

    return this.withActiveUsersCount(currentUser.tenantId, this.requireAnswer(billing));
  }

  async getQuote(
    selection: SubscriptionSelectionBody,
    { tenantId }: CurrentUserType,
  ): Promise<SubscriptionQuoteResponse> {
    return this.requireAnswer(
      await this.subscriptionBillingClient.requestBilling(
        tenantId,
        SUBSCRIPTION_BILLING_ACTIONS.QUOTE,
        subscriptionQuoteSchema,
        selection,
      ),
    );
  }

  /** Returns the payment page. Seats and plugins change only after Mission Control confirms the payment. */
  async startCheckout(
    { selection, confirmation, invitationId }: StartSubscriptionCheckoutBody,
    currentUser: CurrentUserType,
  ): Promise<SubscriptionCheckoutResponse> {
    this.assertNotInSupportMode(currentUser);

    return this.requireAnswer(
      await this.subscriptionBillingClient.requestBilling(
        currentUser.tenantId,
        SUBSCRIPTION_BILLING_ACTIONS.CHECKOUT,
        subscriptionCheckoutSchema,
        { selection, confirmation, invitationId, customer: this.toCustomer(currentUser) },
      ),
    );
  }

  async getChangeQuote(
    selection: SubscriptionChangeSelectionBody,
    { tenantId }: CurrentUserType,
  ): Promise<SubscriptionChangeQuoteResponse> {
    return this.requireAnswer(
      await this.subscriptionBillingClient.requestBilling(
        tenantId,
        SUBSCRIPTION_BILLING_ACTIONS.CHANGE_QUOTE,
        subscriptionChangeQuoteSchema,
        selection,
      ),
    );
  }

  /** Additions return a payment page and wait for the payment; everything else is recorded for the renewal. */
  async changeSubscription(
    change: ChangeSubscriptionBody,
    currentUser: CurrentUserType,
  ): Promise<ChangedSubscriptionResponse> {
    this.assertNotInSupportMode(currentUser);

    return this.requireAnswer(
      await this.subscriptionBillingClient.requestBilling(
        currentUser.tenantId,
        SUBSCRIPTION_BILLING_ACTIONS.CHANGE,
        changedSubscriptionSchema,
        { ...change, customer: this.toCustomer(currentUser) },
      ),
    );
  }

  /** Tells what became of the order that the payment page sent the administrator back with. */
  async getOrder(
    orderId: UUIDType,
    { tenantId }: CurrentUserType,
  ): Promise<SubscriptionOrderResponse> {
    return this.requireAnswer(
      await this.subscriptionBillingClient.requestBilling(
        tenantId,
        SUBSCRIPTION_BILLING_ACTIONS.ORDER,
        subscriptionOrderSchema,
        { orderId },
      ),
    );
  }

  /** Refused when cancelling would by now do something else than the administrator confirmed. */
  async cancelSubscription(
    { cancellation }: CancelSubscriptionBody,
    currentUser: CurrentUserType,
  ): Promise<TenantSubscriptionResponse> {
    return this.switchRenewal(SUBSCRIPTION_BILLING_ACTIONS.CANCEL, currentUser, { cancellation });
  }

  async resumeSubscription(currentUser: CurrentUserType): Promise<TenantSubscriptionResponse> {
    return this.switchRenewal(SUBSCRIPTION_BILLING_ACTIONS.RESUME, currentUser);
  }

  async getPaymentPage(
    request: OpenPaymentPageBody,
    currentUser: CurrentUserType,
  ): Promise<PaymentPageResponse> {
    this.assertNotInSupportMode(currentUser);

    return this.requireAnswer(
      await this.subscriptionBillingClient.requestBilling(
        currentUser.tenantId,
        SUBSCRIPTION_BILLING_ACTIONS.PAYMENT_PAGE,
        paymentPageSchema,
        request,
      ),
    );
  }

  private async switchRenewal(
    action: typeof SUBSCRIPTION_BILLING_ACTIONS.CANCEL | typeof SUBSCRIPTION_BILLING_ACTIONS.RESUME,
    currentUser: CurrentUserType,
    confirmed: Partial<CancelSubscriptionBody> = {},
  ): Promise<TenantSubscriptionResponse> {
    this.assertNotInSupportMode(currentUser);

    const billing = await this.subscriptionBillingClient.requestBilling(
      currentUser.tenantId,
      action,
      subscriptionBillingSchema,
      { ...confirmed, customer: this.toCustomer(currentUser) },
    );

    return this.withActiveUsersCount(currentUser.tenantId, this.requireAnswer(billing));
  }

  private async withActiveUsersCount(
    tenantId: UUIDType,
    billing: SubscriptionBilling | null,
  ): Promise<TenantSubscriptionResponse> {
    if (!billing) return null;

    const activeUsersCount = await this.userLimitRepository.countActiveUsers(tenantId);

    return { ...billing, activeUsersCount };
  }

  private requireAnswer<Answer>(answer: Answer | null): Answer {
    if (answer === null)
      throw new ServiceUnavailableException(TENANT_SUBSCRIPTION_ERRORS.UNAVAILABLE);

    return answer;
  }

  /** Accepting terms and paying are the customer's own decisions, so support may only look. */
  private assertNotInSupportMode({ isSupportMode }: CurrentUserType) {
    if (isSupportMode)
      throw new ForbiddenException(TENANT_SUBSCRIPTION_ERRORS.SUPPORT_MODE_BLOCKED);
  }

  private toCustomer({ userId, email }: CurrentUserType) {
    return { userId, email };
  }
}
