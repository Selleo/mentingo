type BillingAmountProps = {
  label: string;
  amount: string;
};

export function BillingAmount({ label, amount }: BillingAmountProps) {
  return (
    <div className="flex min-w-0 flex-col gap-mds-4">
      <p className="text-sm text-mds-text-muted">{label}</p>
      <p className="font-mds-display text-mds-h3 text-mds-text">{amount}</p>
    </div>
  );
}
