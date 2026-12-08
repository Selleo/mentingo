import MultipleSelector from "~/components/ui/multiselect";

import type { ReactNode } from "react";
import type { Option } from "~/components/ui/multiselect";

type UserMultiSelectProps = {
  value: string[];
  options: Option[];
  onChange: (value: string[]) => void;
  placeholder: string;
  testId?: string;
  getOptionTestId?: (option: Option) => string;
  emptyIndicator?: ReactNode;
};

export const UserMultiSelect = ({
  value,
  options,
  onChange,
  placeholder,
  testId,
  getOptionTestId,
  emptyIndicator,
}: UserMultiSelectProps) => (
  <MultipleSelector
    testId={testId}
    getOptionTestId={getOptionTestId}
    value={value.map((selectedValue) => {
      const option = options.find(({ value: optionValue }) => optionValue === selectedValue);
      return option ?? { value: selectedValue, label: selectedValue };
    })}
    options={options}
    onChange={(selectedOptions) => onChange(selectedOptions.map(({ value }) => value))}
    placeholder={placeholder}
    hidePlaceholderWhenSelected
    hideClearAllButton
    emptyIndicator={emptyIndicator}
    // Same look and height as the design system text field (Input, SelectTrigger) next to it.
    className="flex min-h-[52px] w-full items-center rounded-mds-field border-mds-border-strong bg-mds-bg-field px-mds-16 py-1 hover:border-mds-text-body focus-within:border-mds-focus-ring focus-within:ring-1 focus-within:ring-mds-focus-ring"
    badgeClassName="bg-accent text-accent-foreground text-sm hover:bg-accent"
    commandProps={{ label: placeholder }}
    inputProps={{
      className:
        "w-full outline-none py-0 body-base text-mds-text placeholder:text-mds-text-placeholder",
    }}
    checkbox={false}
  />
);
