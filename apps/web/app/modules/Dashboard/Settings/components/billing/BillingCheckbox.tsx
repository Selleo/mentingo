import { Checkbox } from "~/components/ui/checkbox";

import type { ReactNode } from "react";

type BillingCheckboxProps = {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
  testId: string;
  description?: string;
  disabled?: boolean;
};

export function BillingCheckbox({
  id,
  checked,
  onCheckedChange,
  children,
  testId,
  description,
  disabled,
}: BillingCheckboxProps) {
  const descriptionId = `${id}-description`;

  return (
    <div className="flex items-start gap-mds-12">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(nextChecked) => onCheckedChange(nextChecked === true)}
        aria-describedby={description && descriptionId}
        data-testid={testId}
      />
      <div className="flex flex-col gap-mds-4">
        <label htmlFor={id} className="text-sm leading-5 text-mds-text">
          {children}
        </label>
        {description && (
          <p id={descriptionId} className="text-xs leading-5 text-mds-text-muted">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}
