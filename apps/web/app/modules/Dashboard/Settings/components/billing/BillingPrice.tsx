import { BillingAmount } from "./BillingAmount";

type BillingPriceProps = {
  label: string;
  amount: string;
  /** What the amount consists of. */
  rows: { label: string; value: string | number }[];
};

/** The amount the customer agrees to, with its parts below. */
export function BillingPrice({ label, amount, rows }: BillingPriceProps) {
  return (
    <div className="flex flex-col gap-mds-16 rounded-mds-field border border-mds-border bg-mds-bg-field p-mds-24">
      <BillingAmount label={label} amount={amount} />
      <dl className="flex flex-col gap-mds-8 border-t border-mds-border pt-mds-16 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-mds-16">
            <dt className="text-mds-text-muted">{row.label}</dt>
            <dd className="text-right tabular-nums text-mds-text">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
