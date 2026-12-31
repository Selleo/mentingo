import { createRemixStub } from "@remix-run/testing";
import {
  SUBSCRIPTION_PAYMENT_PAGES,
  SUBSCRIPTION_PLUGIN_STARTS,
  SUBSCRIPTION_PLUGINS,
} from "@repo/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryClient } from "~/api/queryClient";
import { renderWith } from "~/utils/testUtils";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import { BillingTabContent } from "./BillingTabContent";
import {
  ACCEPTED_DOCUMENTS,
  ACTIVE_SUBSCRIPTION,
  ADDITION_QUOTE,
  APPROVED_ORGANIZATION,
  CANCELLED_SUBSCRIPTION,
  COMPANY_AWAITING_APPROVAL,
  FREE_SUBSCRIPTION,
  INVITATION,
  OVERDUE_SUBSCRIPTION,
  PENDING_ORDER,
  PLAN,
  PURCHASE_QUOTE,
  READ_ONLY_SUBSCRIPTIONS,
  REDUCED_SUBSCRIPTION,
  REDUCTION_QUOTE,
  RETURNS_FROM_PAYMENT,
  WAITING_SUBSCRIPTION,
} from "./BillingTabContent.scenarios";

import type { TenantSubscription } from "./billing.types";

const api = vi.hoisted(() => ({
  tenantSubscriptionControllerGetTenantSubscription: vi.fn(),
  tenantSubscriptionControllerGetSubscriptionOrder: vi.fn(),
  tenantSubscriptionControllerGetSubscriptionQuote: vi.fn(),
  tenantSubscriptionControllerStartSubscriptionCheckout: vi.fn(),
  tenantSubscriptionControllerGetSubscriptionChangeQuote: vi.fn(),
  tenantSubscriptionControllerChangeSubscription: vi.fn(),
  tenantSubscriptionControllerCancelSubscription: vi.fn(),
  tenantSubscriptionControllerResumeSubscription: vi.fn(),
  tenantSubscriptionControllerOpenSubscriptionPaymentPage: vi.fn(),
}));
const currentUser = vi.hoisted(() => ({ isSupportMode: false }));

vi.mock("~/api/api-client", () => ({ ApiClient: { api } }));
vi.mock("~/api/queries", () => ({ useCurrentUser: () => ({ data: currentUser }) }));

const PAYMENT_PAGE_URL = "https://pay.example.test/session";
const {
  BILLING_CANCEL,
  BILLING_CANCELLATION,
  BILLING_CHANGE_CARD,
  BILLING_CHANGE_PLAN,
  BILLING_CHANGE_SUMMARY,
  BILLING_CHECKOUT_NOTICE,
  BILLING_CONFIRM_CANCELLATION,
  BILLING_CONFIRM_CHANGE,
  BILLING_ORDER,
  BILLING_PAY_OVERDUE,
  BILLING_PLAN_FORM,
  BILLING_PLUGINS_ENDING,
  BILLING_RESUME,
  BILLING_SEATS_INPUT,
  BILLING_SHOW_PRICE,
  BILLING_SUBSCRIPTION,
  BILLING_SUMMARY,
  BILLING_WITHDRAW_CHANGE,
  billingDocument,
  billingPlugin,
  billingPluginStart,
} = SETTINGS_PAGE_HANDLES;

const answerWith = (data: unknown) => ({ data: { data } });

describe("BillingTabContent", () => {
  const openPage = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("location", { ...window.location, assign: openPage });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    queryClient.clear();
    openPage.mockReset();
    Object.values(api).forEach((request) => request.mockReset());
    currentUser.isSupportMode = false;
  });

  const showBilling = (state: Partial<TenantSubscription> = {}, search = "") => {
    api.tenantSubscriptionControllerGetTenantSubscription.mockResolvedValue(
      answerWith({ ...APPROVED_ORGANIZATION, ...state }),
    );
    const SettingsStub = createRemixStub([{ path: "/settings", Component: BillingTabContent }]);

    renderWith().render(
      <QueryClientProvider client={queryClient}>
        <SettingsStub initialEntries={[`/settings?tab=billing${search}`]} />
      </QueryClientProvider>,
    );
  };
  const click = async (handle: string) => fireEvent.click(await screen.findByTestId(handle));
  const chooseSeats = async (seats: number) =>
    fireEvent.change(await screen.findByTestId(BILLING_SEATS_INPUT), {
      target: { value: String(seats) },
    });

  describe("buying", () => {
    beforeEach(() => {
      api.tenantSubscriptionControllerGetSubscriptionQuote.mockResolvedValue(
        answerWith(PURCHASE_QUOTE),
      );
    });

    it("orders at the shown price only after the documents are accepted", async () => {
      api.tenantSubscriptionControllerStartSubscriptionCheckout.mockResolvedValue(
        answerWith({ checkoutUrl: PAYMENT_PAGE_URL }),
      );
      showBilling();
      await chooseSeats(50);
      await click(BILLING_SHOW_PRICE);
      expect(await screen.findByTestId(BILLING_ORDER)).toBeDisabled();

      await click(billingDocument("terms"));
      await waitFor(() => expect(screen.getByTestId(BILLING_ORDER)).toBeEnabled());
      await click(BILLING_ORDER);

      await waitFor(() => expect(openPage).toHaveBeenCalledWith(PAYMENT_PAGE_URL));
      expect(api.tenantSubscriptionControllerStartSubscriptionCheckout).toHaveBeenCalledWith({
        selection: expect.objectContaining({ seats: 50 }),
        confirmation: {
          expectedGrossMinor: PURCHASE_QUOTE.grossMinor,
          acceptedDocuments: ACCEPTED_DOCUMENTS,
          soleTrader: null,
        },
      });
    });

    it("shows prices but offers no payment before the company is approved", async () => {
      showBilling({ account: COMPANY_AWAITING_APPROVAL });
      await click(BILLING_SHOW_PRICE);

      expect(await screen.findByTestId(BILLING_SUMMARY)).toBeInTheDocument();
      expect(screen.queryByTestId(BILLING_ORDER)).toBeNull();
    });

    it("offers no purchase of a period that is already paid by invoice", async () => {
      showBilling({ invoicedUntil: INVITATION.firstChargeAt });

      expect(await screen.findByText(/You can buy online from 10 Feb 2027/)).toBeInTheDocument();
      expect(screen.queryByTestId(BILLING_PLAN_FORM)).toBeNull();
    });

    it("does not accept fewer seats than active users", async () => {
      showBilling();
      await chooseSeats(APPROVED_ORGANIZATION.activeUsersCount - 1);

      expect(screen.getByTestId(BILLING_SHOW_PRICE)).toBeDisabled();
    });
  });

  describe("accepting an offer", () => {
    it.each([
      { description: "billed by hand", subscription: null },
      { description: "with free access", subscription: FREE_SUBSCRIPTION },
    ])("lets an organization $description accept exactly the offer", async ({ subscription }) => {
      api.tenantSubscriptionControllerStartSubscriptionCheckout.mockResolvedValue(
        answerWith({ checkoutUrl: PAYMENT_PAGE_URL }),
      );
      showBilling({ subscription, invitation: INVITATION });

      const offer = await screen.findByTestId(BILLING_SUMMARY);
      expect(offer).toHaveTextContent("First payment on 10 Feb 2027");
      expect(offer).not.toHaveTextContent("To pay now");
      expect(screen.queryByTestId(BILLING_PLAN_FORM)).toBeNull();

      await click(billingDocument("terms"));
      await waitFor(() => expect(screen.getByTestId(BILLING_ORDER)).toBeEnabled());
      await click(BILLING_ORDER);

      await waitFor(() => expect(openPage).toHaveBeenCalledWith(PAYMENT_PAGE_URL));
      expect(api.tenantSubscriptionControllerStartSubscriptionCheckout).toHaveBeenCalledWith({
        selection: PLAN,
        invitationId: INVITATION.id,
        confirmation: {
          expectedGrossMinor: PURCHASE_QUOTE.grossMinor,
          acceptedDocuments: ACCEPTED_DOCUMENTS,
          soleTrader: null,
        },
      });
    });

    it("shows the first payment instead of a renewal until it is taken", async () => {
      showBilling({ subscription: WAITING_SUBSCRIPTION });

      const details = await screen.findByTestId(BILLING_SUBSCRIPTION);
      expect(details).toHaveTextContent("First payment on");
      expect(details).not.toHaveTextContent("Renews on");
    });

    it("shows free access without a renewal or a card", async () => {
      showBilling({ subscription: FREE_SUBSCRIPTION });

      const details = await screen.findByTestId(BILLING_SUBSCRIPTION);
      expect(details).toHaveTextContent("Free");
      expect(details).not.toHaveTextContent("Renews on");
      expect(screen.queryByTestId(BILLING_CHANGE_CARD)).toBeNull();
    });
  });

  describe("returning from the payment page", () => {
    it.each(RETURNS_FROM_PAYMENT)("explains that $description", async (scenario) => {
      const order = { ...PENDING_ORDER, ...scenario.order };
      api.tenantSubscriptionControllerGetSubscriptionOrder.mockResolvedValue(answerWith(order));
      showBilling(scenario.state, `&checkout=returned&order=${order.id}`);

      await waitFor(() =>
        expect(screen.getByTestId(BILLING_CHECKOUT_NOTICE)).toHaveTextContent(scenario.title),
      );
      expect(screen.queryAllByTestId(BILLING_PLAN_FORM)).toHaveLength(scenario.canBuy ? 1 : 0);
      expect(api.tenantSubscriptionControllerGetSubscriptionOrder).toHaveBeenCalledWith(order.id);
    });

    it("never shows success without knowing the order", async () => {
      showBilling({ subscription: ACTIVE_SUBSCRIPTION }, "&checkout=returned");

      expect(await screen.findByTestId(BILLING_CHECKOUT_NOTICE)).toHaveTextContent(
        "Confirming your payment",
      );
    });
  });

  describe("changing", () => {
    it("pays for added seats at the shown prices", async () => {
      api.tenantSubscriptionControllerGetSubscriptionChangeQuote.mockResolvedValue(
        answerWith(ADDITION_QUOTE),
      );
      api.tenantSubscriptionControllerChangeSubscription.mockResolvedValue(
        answerWith({ checkoutUrl: PAYMENT_PAGE_URL }),
      );
      showBilling({ subscription: ACTIVE_SUBSCRIPTION });
      await click(BILLING_CHANGE_PLAN);
      expect(await screen.findByTestId(BILLING_SEATS_INPUT)).toHaveValue(PLAN.seats);
      await chooseSeats(80);
      await click(BILLING_SHOW_PRICE);

      const summary = await screen.findByTestId(BILLING_CHANGE_SUMMARY);
      expect(summary).toHaveTextContent("124.37");
      expect(summary).toHaveTextContent("1,468.01");
      await click(BILLING_CONFIRM_CHANGE);

      await waitFor(() => expect(openPage).toHaveBeenCalledWith(PAYMENT_PAGE_URL));
      expect(api.tenantSubscriptionControllerChangeSubscription).toHaveBeenCalledWith({
        selection: { ...PLAN, seats: 80 },
        expectedNowGrossMinor: 12_437,
        expectedRenewalGrossMinor: 146_801,
      });
    });

    it("records fewer seats for the renewal and returns to the subscription", async () => {
      api.tenantSubscriptionControllerGetSubscriptionChangeQuote.mockResolvedValue(
        answerWith(REDUCTION_QUOTE),
      );
      api.tenantSubscriptionControllerChangeSubscription.mockResolvedValue(
        answerWith({ checkoutUrl: null }),
      );
      showBilling({ subscription: ACTIVE_SUBSCRIPTION });
      await click(BILLING_CHANGE_PLAN);
      await chooseSeats(50);
      await click(BILLING_SHOW_PRICE);
      await click(BILLING_CONFIRM_CHANGE);

      expect(await screen.findByTestId(BILLING_SUBSCRIPTION)).toBeInTheDocument();
      expect(api.tenantSubscriptionControllerChangeSubscription).toHaveBeenCalledWith(
        expect.objectContaining({ expectedNowGrossMinor: 0, expectedRenewalGrossMinor: 108_240 }),
      );
      expect(api.tenantSubscriptionControllerGetSubscriptionChangeQuote).toHaveBeenCalledTimes(1);
      expect(openPage).not.toHaveBeenCalled();
    });

    it("undoes a planned change by asking for the current plan", async () => {
      api.tenantSubscriptionControllerGetSubscriptionChangeQuote.mockResolvedValue(
        answerWith(REDUCTION_QUOTE),
      );
      showBilling({ subscription: REDUCED_SUBSCRIPTION });
      await click(BILLING_WITHDRAW_CHANGE);
      await screen.findByTestId(BILLING_CHANGE_SUMMARY);

      expect(api.tenantSubscriptionControllerGetSubscriptionChangeQuote).toHaveBeenCalledWith(PLAN);
    });
  });

  describe("plugins", () => {
    const { CONTENT_MARKETPLACE, PHISHING } = SUBSCRIPTION_PLUGINS;

    it("shows a plugin that is not set up without letting it be chosen", async () => {
      showBilling();

      const phishing = await screen.findByTestId(billingPlugin(PHISHING));
      expect(phishing).toBeDisabled();
      expect(phishing).toHaveAccessibleDescription("Contact us to set this up.");
    });

    it.each([
      { description: "when paying", subscription: null, warning: "switched off when you pay" },
      {
        description: "on the first payment",
        subscription: WAITING_SUBSCRIPTION,
        warning: "switched off on 10 Feb 2027",
      },
    ])("warns about a plugin that ends $description until it is added", async (scenario) => {
      showBilling({ subscription: scenario.subscription });
      if (scenario.subscription) await click(BILLING_CHANGE_PLAN);

      const marketplace = await screen.findByTestId(billingPlugin(CONTENT_MARKETPLACE));
      expect(marketplace).toHaveAccessibleName(/On now/);
      expect(marketplace).toHaveAccessibleDescription(expect.stringContaining(scenario.warning));

      fireEvent.click(marketplace);
      expect(marketplace).not.toHaveAccessibleDescription();
    });

    it("does not warn about a plugin that stays without being paid for", async () => {
      showBilling({ subscription: ACTIVE_SUBSCRIPTION, pluginIdsKeptOnlyByPlan: [] });
      await click(BILLING_CHANGE_PLAN);

      const marketplace = await screen.findByTestId(billingPlugin(CONTENT_MARKETPLACE));
      expect(marketplace).toHaveAccessibleName(/On now/);
      expect(marketplace).not.toHaveAccessibleDescription();
    });

    describe("choosing when a new plugin starts", () => {
      const { NOW, NEXT_PAYMENT } = SUBSCRIPTION_PLUGIN_STARTS;

      beforeEach(() =>
        api.tenantSubscriptionControllerGetSubscriptionChangeQuote.mockResolvedValue(
          answerWith({
            ...ADDITION_QUOTE,
            now: { ...ADDITION_QUOTE.now, seats: null, pluginIds: [CONTENT_MARKETPLACE] },
          }),
        ),
      );

      it.each([
        { description: "running plan", subscription: ACTIVE_SUBSCRIPTION, byDefault: NOW },
        {
          description: "plan before its first payment",
          subscription: WAITING_SUBSCRIPTION,
          byDefault: NEXT_PAYMENT,
        },
      ])("offers both starts for a $description", async ({ subscription, byDefault }) => {
        showBilling({
          subscription,
          enabledPluginIds: [SUBSCRIPTION_PLUGINS.COMPETENCIES],
          pluginIdsKeptOnlyByPlan: [],
        });
        await click(BILLING_CHANGE_PLAN);
        expect(screen.queryByTestId(billingPluginStart(NOW))).toBeNull();

        await click(billingPlugin(CONTENT_MARKETPLACE));
        expect(await screen.findByTestId(billingPluginStart(byDefault))).toBeChecked();
        await click(billingPluginStart(NOW));
        await click(BILLING_SHOW_PRICE);

        const summary = await screen.findByTestId(BILLING_CHANGE_SUMMARY);
        expect(summary).toHaveTextContent("Content marketplace");
        expect(api.tenantSubscriptionControllerGetSubscriptionChangeQuote).toHaveBeenLastCalledWith(
          {
            ...PLAN,
            pluginIds: [...PLAN.pluginIds, CONTENT_MARKETPLACE],
            pluginsStart: NOW,
          },
        );
      });

      it("does not ask during a first purchase, which starts everything at once", async () => {
        api.tenantSubscriptionControllerGetSubscriptionQuote.mockResolvedValue(
          answerWith(PURCHASE_QUOTE),
        );
        showBilling({ enabledPluginIds: [], pluginIdsKeptOnlyByPlan: [] });
        await click(billingPlugin(CONTENT_MARKETPLACE));
        expect(screen.queryByTestId(billingPluginStart(NOW))).toBeNull();
        await click(BILLING_SHOW_PRICE);
        await screen.findByTestId(BILLING_SUMMARY);

        expect(api.tenantSubscriptionControllerGetSubscriptionQuote).toHaveBeenCalledWith(
          expect.not.objectContaining({ pluginsStart: expect.anything() }),
        );
      });
    });

    it("warns on the subscription until the plugin is in the plan", async () => {
      showBilling({ subscription: WAITING_SUBSCRIPTION });
      expect(await screen.findByTestId(BILLING_PLUGINS_ENDING)).toHaveTextContent(
        "Content marketplace",
      );
    });

    it("does not warn once a planned change adds the plugin", async () => {
      const scheduledChange = {
        ...PLAN,
        pluginIds: [CONTENT_MARKETPLACE],
        effectiveAt: WAITING_SUBSCRIPTION.currentPeriodEndsAt,
      };
      showBilling({ subscription: { ...WAITING_SUBSCRIPTION, scheduledChange } });
      await screen.findByTestId(BILLING_SUBSCRIPTION);

      expect(screen.queryByTestId(BILLING_PLUGINS_ENDING)).toBeNull();
    });
  });

  describe("cancelling", () => {
    it("cancels only after the end date was shown", async () => {
      api.tenantSubscriptionControllerCancelSubscription.mockResolvedValue(answerWith(null));
      showBilling({ subscription: ACTIVE_SUBSCRIPTION });
      await click(BILLING_CANCEL);

      expect(await screen.findByTestId(BILLING_CANCELLATION)).toHaveTextContent("10 Feb 2027");
      expect(api.tenantSubscriptionControllerCancelSubscription).not.toHaveBeenCalled();
      await click(BILLING_CONFIRM_CANCELLATION);

      expect(await screen.findByTestId(BILLING_SUBSCRIPTION)).toBeInTheDocument();
      expect(api.tenantSubscriptionControllerCancelSubscription.mock.calls).toEqual([
        [{ cancellation: ACTIVE_SUBSCRIPTION.cancellation }],
      ]);
    });

    it("asks again on the new terms when cancelling would end access at once by now", async () => {
      api.tenantSubscriptionControllerCancelSubscription.mockRejectedValue(new Error("conflict"));
      showBilling({ subscription: ACTIVE_SUBSCRIPTION });
      await click(BILLING_CANCEL);
      await screen.findByTestId(BILLING_CANCELLATION);
      api.tenantSubscriptionControllerGetTenantSubscription.mockResolvedValue(
        answerWith({ ...APPROVED_ORGANIZATION, subscription: OVERDUE_SUBSCRIPTION }),
      );
      await click(BILLING_CONFIRM_CANCELLATION);

      await waitFor(() =>
        expect(screen.getByTestId(BILLING_CANCELLATION)).toHaveTextContent("end immediately"),
      );
    });

    it("warns that an unpaid subscription ends immediately", async () => {
      showBilling({ subscription: OVERDUE_SUBSCRIPTION });
      await click(BILLING_CANCEL);

      expect(await screen.findByTestId(BILLING_CANCELLATION)).toHaveTextContent("end immediately");
    });

    it("takes a cancellation back", async () => {
      api.tenantSubscriptionControllerResumeSubscription.mockResolvedValue(answerWith(null));
      showBilling({ subscription: CANCELLED_SUBSCRIPTION });
      await click(BILLING_RESUME);

      await waitFor(() =>
        expect(api.tenantSubscriptionControllerResumeSubscription).toHaveBeenCalledTimes(1),
      );
      expect(screen.queryByTestId(BILLING_CHANGE_PLAN)).toBeNull();
    });
  });

  it.each([
    { handle: BILLING_PAY_OVERDUE, purpose: SUBSCRIPTION_PAYMENT_PAGES.PAY_OVERDUE },
    { handle: BILLING_CHANGE_CARD, purpose: SUBSCRIPTION_PAYMENT_PAGES.CHANGE_PAYMENT_METHOD },
  ])("opens the payment provider's page to $purpose", async ({ handle, purpose }) => {
    api.tenantSubscriptionControllerOpenSubscriptionPaymentPage.mockResolvedValue(
      answerWith({ url: PAYMENT_PAGE_URL }),
    );
    showBilling({ subscription: OVERDUE_SUBSCRIPTION });
    await click(handle);

    await waitFor(() => expect(openPage).toHaveBeenCalledWith(PAYMENT_PAGE_URL));
    expect(api.tenantSubscriptionControllerOpenSubscriptionPaymentPage).toHaveBeenCalledWith({
      purpose,
    });
  });

  it.each(READ_ONLY_SUBSCRIPTIONS)(
    "lets support staff only look at an $description subscription",
    async ({ subscription }) => {
      currentUser.isSupportMode = true;
      showBilling({ subscription });
      await screen.findByTestId(BILLING_SUBSCRIPTION);

      for (const handle of [
        BILLING_CANCEL,
        BILLING_CHANGE_CARD,
        BILLING_CHANGE_PLAN,
        BILLING_PAY_OVERDUE,
        BILLING_RESUME,
      ])
        expect(screen.queryByTestId(handle)).toBeNull();
    },
  );
});
