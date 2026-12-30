import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Type, type Static, type TSchema } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import axios, { HttpStatusCode } from "axios";
import { match } from "ts-pattern";

import { InstallationSigningService } from "src/integration/installation-signing.service";
import { isAllowedPluginOrigin } from "src/integration/utils/integration-plugin-origin.utils";

import {
  SUBSCRIPTION_BILLING_ACTIONS,
  SUBSCRIPTION_BILLING_METHODS,
  SUBSCRIPTION_BILLING_TIMEOUT_MS,
  SUBSCRIPTION_PAYMENT_TIMEOUT_MS,
  SUBSCRIPTION_REFUSAL_MESSAGES,
  TENANT_SUBSCRIPTION_ERRORS,
} from "./tenant-subscription.constants";

import type { SubscriptionBillingAction } from "./tenant-subscription.constants";
import type { UUIDType } from "src/common";
import type { SignedTenantRequest } from "src/integration/integration.types";

const refusalSchema = Type.Object({ code: Type.String() });

/** Asks Mission Control, which owns prices, payments and subscriptions, on behalf of one tenant. */
@Injectable()
export class SubscriptionBillingClient {
  private readonly logger = new Logger(SubscriptionBillingClient.name);

  constructor(private readonly installationSigningService: InstallationSigningService) {}

  /** Returns null when this installation has no Mission Control that handles subscriptions. */
  async requestBilling<ResponseSchema extends TSchema>(
    tenantId: UUIDType,
    action: SubscriptionBillingAction,
    responseSchema: ResponseSchema,
    input?: unknown,
  ): Promise<Static<ResponseSchema> | null> {
    const method = SUBSCRIPTION_BILLING_METHODS[action];
    const body = input === undefined ? "" : JSON.stringify(input);
    const signedRequest = await this.installationSigningService.signTenantRequest(tenantId, {
      purpose: `billing-${action}:v1`,
      method,
      path: `/billing/v1/core/${encodeURIComponent(tenantId)}/${action}`,
      body,
    });

    if (!signedRequest) return null;

    const response = await this.sendSignedRequest(signedRequest, action, body);

    if (response.status === HttpStatusCode.Ok) {
      if (response.data === null || Value.Check(responseSchema, response.data))
        return response.data;

      this.logger.error(`Subscription ${action} returned an unexpected response`);
      throw new ServiceUnavailableException(TENANT_SUBSCRIPTION_ERRORS.UNAVAILABLE);
    }

    const refusalCode = Value.Check(refusalSchema, response.data) ? response.data.code : undefined;

    if (response.status === HttpStatusCode.NotFound && !refusalCode) return null;

    throw this.toHttpException(response.status, refusalCode, action);
  }

  private async sendSignedRequest(
    { url, headers }: SignedTenantRequest,
    action: SubscriptionBillingAction,
    body: string,
  ) {
    if (!(await isAllowedPluginOrigin(url.origin)))
      throw new ServiceUnavailableException(TENANT_SUBSCRIPTION_ERRORS.UNAVAILABLE);

    const timeout = match(action)
      .with(
        SUBSCRIPTION_BILLING_ACTIONS.CHECKOUT,
        SUBSCRIPTION_BILLING_ACTIONS.CHANGE,
        SUBSCRIPTION_BILLING_ACTIONS.CANCEL,
        SUBSCRIPTION_BILLING_ACTIONS.RESUME,
        SUBSCRIPTION_BILLING_ACTIONS.PAYMENT_PAGE,
        () => SUBSCRIPTION_PAYMENT_TIMEOUT_MS,
      )
      .with(
        SUBSCRIPTION_BILLING_ACTIONS.OVERVIEW,
        SUBSCRIPTION_BILLING_ACTIONS.ACCOUNT,
        SUBSCRIPTION_BILLING_ACTIONS.QUOTE,
        SUBSCRIPTION_BILLING_ACTIONS.CHANGE_QUOTE,
        SUBSCRIPTION_BILLING_ACTIONS.ORDER,
        () => SUBSCRIPTION_BILLING_TIMEOUT_MS,
      )
      .exhaustive();

    try {
      return await axios.request<unknown>({
        url: url.href,
        method: SUBSCRIPTION_BILLING_METHODS[action],
        headers: { ...headers, ...(body && { "Content-Type": "application/json" }) },
        ...(body && { data: body }),
        maxRedirects: 0,
        proxy: false,
        validateStatus: () => true,
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      this.logger.warn(`Subscription ${action} got no answer`);
      throw new ServiceUnavailableException(TENANT_SUBSCRIPTION_ERRORS.UNAVAILABLE);
    }
  }

  private toHttpException(
    status: number,
    refusalCode: string | undefined,
    action: SubscriptionBillingAction,
  ) {
    const message = refusalCode && SUBSCRIPTION_REFUSAL_MESSAGES.get(refusalCode);

    if (!message) {
      this.logger.error(
        `Subscription ${action} failed: status ${status}, code ${refusalCode ?? "none"}`,
      );
      return new ServiceUnavailableException(TENANT_SUBSCRIPTION_ERRORS.UNAVAILABLE);
    }

    return match(status)
      .with(HttpStatusCode.BadRequest, () => new BadRequestException(message))
      .with(HttpStatusCode.NotFound, () => new NotFoundException(message))
      .with(HttpStatusCode.Conflict, () => new ConflictException(message))
      .otherwise(() => new ServiceUnavailableException(message));
  }
}
