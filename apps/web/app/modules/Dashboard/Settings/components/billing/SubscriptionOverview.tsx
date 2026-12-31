import { StatusBadge } from "~/components/ui/status-badge";

import { BillingAmount } from "./BillingAmount";

type SubscriptionOverviewProps = {
  status: string;
  isActive: boolean;
  /** Missing when no further payment is planned. */
  nextPayment?: { label: string; amount: string };
  facts: { label: string; value: string | number }[];
};

export function SubscriptionOverview({
  status,
  isActive,
  nextPayment,
  facts,
}: SubscriptionOverviewProps) {
  return (
    <div className="flex flex-col gap-mds-16 rounded-mds-field border border-mds-border bg-mds-bg-field p-mds-24">
      <div className="flex flex-wrap items-start justify-between gap-mds-12">
        {nextPayment && <BillingAmount {...nextPayment} />}
        <StatusBadge variant={isActive ? "success" : "accent"}>{status}</StatusBadge>
      </div>
      <dl className="grid grid-cols-1 gap-mds-16 border-t border-mds-border pt-mds-16 text-sm sm:grid-cols-2">
        {facts.map(({ label, value }) => (
          <div key={label} className="flex min-w-0 flex-col gap-mds-4">
            <dt className="text-mds-text-muted">{label}</dt>
            <dd className="font-semibold text-mds-text">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
