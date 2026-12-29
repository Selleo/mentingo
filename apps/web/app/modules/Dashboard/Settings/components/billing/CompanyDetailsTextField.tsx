import { useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { FormValidationError } from "~/components/ui/form-validation-error";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";

import type { CompanyDetails } from "./companyDetails.schema";
import type { InputHTMLAttributes } from "react";

type CompanyDetailsTextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  name: Exclude<keyof CompanyDetails, "countryCode" | "language">;
  label: string;
  help?: string;
};

export function CompanyDetailsTextField({
  name,
  label,
  help,
  ...inputProps
}: CompanyDetailsTextFieldProps) {
  const { t } = useTranslation();
  const {
    register,
    formState: { errors },
  } = useFormContext<CompanyDetails>();

  const id = `billing-${name}`;
  const errorMessage = errors[name]?.message;

  return (
    <div className="flex flex-col gap-mds-8">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-invalid={Boolean(errorMessage)} {...inputProps} {...register(name)} />
      {help && <p className="text-xs text-mds-text-muted">{help}</p>}
      {errorMessage && <FormValidationError message={t(errorMessage)} />}
    </div>
  );
}
