import { Checkbox } from "~/components/ui/checkbox";

import type { ReactNode } from "react";

type BillingCheckboxProps = {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
  testId: string;
};

export function BillingCheckbox({
  id,
  checked,
  onCheckedChange,
  children,
  testId,
}: BillingCheckboxProps) {
  return (
    <div className="flex items-start gap-mds-12">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(nextChecked) => onCheckedChange(nextChecked === true)}
        data-testid={testId}
      />
      <label htmlFor={id} className="text-sm leading-5 text-mds-text">
        {children}
      </label>
    </div>
  );
}
