import { Controller, useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormValidationError } from "~/components/ui/form-validation-error";
import { Label } from "~/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";

import type { CompanyDetails } from "./companyDetails.schema";

type CompanyDetailsSelectProps = {
  name: "countryCode" | "language";
  label: string;
  help?: string;
  placeholder?: string;
  options: { value: string; label: string }[];
};

export function CompanyDetailsSelect({
  name,
  label,
  help,
  placeholder,
  options,
}: CompanyDetailsSelectProps) {
  const { t } = useTranslation();
  const { control } = useFormContext<CompanyDetails>();
  const id = `billing-${name}`;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState: { error } }) => (
        <div className="flex flex-col gap-mds-8">
          <Label htmlFor={id}>{label}</Label>
          <Select value={field.value} onValueChange={field.onChange} disabled={field.disabled}>
            <SelectTrigger id={id} ref={field.ref} aria-invalid={Boolean(error)}>
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {help && <p className="text-xs text-mds-text-muted">{help}</p>}
          {error?.message && <FormValidationError message={t(error.message)} />}
        </div>
      )}
    />
  );
}
