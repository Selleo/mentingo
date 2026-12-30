import type { ActivityLogActionType } from "@repo/shared";

export type ActivityLogFilterOption<TValue extends string> = {
  value: TValue;
  label: string;
};

export type ActivityLogActionOption = ActivityLogFilterOption<ActivityLogActionType>;

export const getSelectedOptionLabel = <TValue extends string>(
  options: ActivityLogFilterOption<TValue>[],
  value: TValue | undefined,
) => options.find((option) => option.value === value)?.label;

export const getSelectedActionLabel = (
  options: ActivityLogActionOption[],
  values: ActivityLogActionType[],
  placeholder: string,
  selectedCountLabel: string,
) => {
  if (values.length === 0) return placeholder;

  if (values.length === 1) {
    return getSelectedOptionLabel(options, values[0]) ?? placeholder;
  }

  return selectedCountLabel;
};
