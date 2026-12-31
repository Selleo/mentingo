import {
  SUBSCRIPTION_ORDER_FULFILLMENTS,
  SUBSCRIPTION_ORDER_KINDS,
  SUBSCRIPTION_ORDER_PAYMENTS,
  SUBSCRIPTION_STATUSES,
} from "@repo/shared";
import { match } from "ts-pattern";

import {
  ACTIVE_SUBSCRIPTION,
  ADDITION_QUOTE,
  PENDING_ORDER,
  PURCHASE_QUOTE,
  REDUCTION_QUOTE,
} from "~/modules/Dashboard/Settings/components/billing/BillingTabContent.scenarios";

import type { Page, Request } from "@playwright/test";
import type {
  PaidSubscription,
  SubscriptionSelection,
  TenantSubscription,
} from "~/modules/Dashboard/Settings/components/billing/billing.types";
import type { CompanyDetails } from "~/modules/Dashboard/Settings/components/billing/companyDetails.schema";

const SUBSCRIPTION_API_PATH = "/api/tenant-subscription";

export const PAYMENT_PAGE_URL = "https://payments.example.test/checkout";
export const OVERDUE_PAYMENT_PAGE_URL = "https://payments.example.test/pay_overdue";

/**
 * Subscriptions are sold by an external service that the test environment does not have. This stands in for it
 * and remembers what the administrator did, so the page always shows the state its own requests led to.
 */
export const mockTenantSubscriptionFlow = async (page: Page, initialState: TenantSubscription) => {
  let state = initialState;
  let paidSelection: SubscriptionSelection | null = null;
  let order = PENDING_ORDER;

  const updateSubscription = (change: Partial<PaidSubscription>) => {
    state = {
      ...state,
      subscription: { ...ACTIVE_SUBSCRIPTION, ...state.subscription, ...change },
    };
  };
  const addsSeats = ({ seats }: SubscriptionSelection) => seats > (state.subscription?.seats ?? 0);

  const respond = (request: Request) => {
    const { pathname } = new URL(request.url());
    const action = pathname.slice(pathname.indexOf(SUBSCRIPTION_API_PATH)).split("/")[3] ?? "";

    return match(action)
      .with("", () => state)
      .with("company-details", () => {
        const companyDetails = request.postDataJSON() as CompanyDetails;
        state = { ...state, account: { ...companyDetails, isApproved: false } };

        return state;
      })
      .with("orders", () => order)
      .with("quote", () => PURCHASE_QUOTE)
      .with("checkout", () => {
        paidSelection = request.postDataJSON().selection;
        order = { ...PENDING_ORDER, kind: SUBSCRIPTION_ORDER_KINDS.PURCHASE };

        return { orderId: PENDING_ORDER.id, checkoutUrl: PAYMENT_PAGE_URL };
      })
      .with("change-quote", () =>
        addsSeats(request.postDataJSON()) ? ADDITION_QUOTE : REDUCTION_QUOTE,
      )
      .with("change", () => {
        const { selection } = request.postDataJSON() as { selection: SubscriptionSelection };

        if (addsSeats(selection)) {
          paidSelection = selection;
          order = { ...PENDING_ORDER, kind: SUBSCRIPTION_ORDER_KINDS.CHANGE };
          state = { ...state, hasOpenCheckout: true };

          return { orderId: PENDING_ORDER.id, checkoutUrl: PAYMENT_PAGE_URL };
        }

        const isCurrentPlan = selection.seats === state.subscription?.seats;
        updateSubscription({
          scheduledChange: isCurrentPlan
            ? null
            : { ...selection, effectiveAt: ACTIVE_SUBSCRIPTION.currentPeriodEndsAt },
        });

        return { orderId: null, checkoutUrl: null };
      })
      .with("cancel", () => {
        updateSubscription({
          status: SUBSCRIPTION_STATUSES.CANCELLING,
          accessEndsAt: ACTIVE_SUBSCRIPTION.currentPeriodEndsAt,
          cancellation: null,
        });

        return state;
      })
      .with("resume", () => {
        updateSubscription({
          status: SUBSCRIPTION_STATUSES.ACTIVE,
          accessEndsAt: null,
          cancellation: ACTIVE_SUBSCRIPTION.cancellation,
        });

        return state;
      })
      .with("payment-page", () => ({ url: OVERDUE_PAYMENT_PAGE_URL }))
      .otherwise(() => null);
  };

  await page.route(
    ({ pathname }) => pathname.startsWith(SUBSCRIPTION_API_PATH),
    (route) => route.fulfill({ json: { data: respond(route.request()) } }),
  );
  await page.route("https://payments.example.test/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Payment</title>" }),
  );

  return {
    approveCompany: () => {
      if (state.account) state = { ...state, account: { ...state.account, isApproved: true } };
    },
    /** The payment provider has confirmed the last payment. */
    confirmPayment: () => {
      if (!paidSelection) throw new Error("Nothing was ordered");

      updateSubscription(paidSelection);
      state = { ...state, hasOpenCheckout: false };
      order = {
        ...order,
        payment: SUBSCRIPTION_ORDER_PAYMENTS.PAID,
        fulfillment: SUBSCRIPTION_ORDER_FULFILLMENTS.FULFILLED,
      };
    },
  };
};
