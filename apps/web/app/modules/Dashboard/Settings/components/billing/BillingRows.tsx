import type { ReactNode } from "react";

type BillingRowsProps = {
  rows: { label: string; value: ReactNode }[];
};

export function BillingRows({ rows }: BillingRowsProps) {
  return (
    <dl className="flex flex-col divide-y divide-mds-border">
      {rows.map(({ label, value }) => (
        <div
          key={label}
          className="flex items-baseline justify-between gap-mds-16 py-mds-8 text-sm"
        >
          <dt className="text-mds-text-muted">{label}</dt>
          <dd className="text-right font-semibold text-mds-text">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
