import { zodResolver } from "@hookform/resolvers/zod";
import {
  isSupportedLanguage,
  SUBSCRIPTION_COUNTRY_CODES,
  SUPPORTED_LANGUAGES,
  type SupportedLanguages,
} from "@repo/shared";
import { useMemo } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { useSaveCompanyDetails } from "~/api/mutations/admin/useSaveCompanyDetails";
import { Button } from "~/components/ui/button";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";
import { SettingsSection } from "../SettingsSection";

import { companyDetailsSchema, type CompanyDetails } from "./companyDetails.schema";
import { CompanyDetailsSelect } from "./CompanyDetailsSelect";
import { CompanyDetailsTextField } from "./CompanyDetailsTextField";

import type { TenantSubscription } from "./billing.types";

type CompanyDetailsFormProps = {
  tenantSubscription: TenantSubscription;
  isReadOnly: boolean;
};

export function CompanyDetailsForm({
  tenantSubscription: { account, suggestedAccount },
  isReadOnly,
}: CompanyDetailsFormProps) {
  const { t, i18n } = useTranslation();
  const { mutate: saveCompanyDetails, isPending } = useSaveCompanyDetails();

  const knownDetails = account ?? suggestedAccount;
  const form = useForm<CompanyDetails>({
    resolver: zodResolver(companyDetailsSchema),
    disabled: isReadOnly,
    values: {
      companyName: knownDetails?.companyName ?? "",
      countryCode: knownDetails?.countryCode ?? "",
      taxId: knownDetails?.taxId ?? "",
      address: knownDetails?.address ?? "",
      billingEmail: knownDetails?.billingEmail ?? "",
      language: toSupportedLanguage(knownDetails?.language ?? i18n.language),
    },
  });

  const countryOptions = useMemo(() => {
    const countryNames = new Intl.DisplayNames([i18n.language], { type: "region" });

    return SUBSCRIPTION_COUNTRY_CODES.map((countryCode) => ({
      value: countryCode,
      label: countryNames.of(countryCode) ?? countryCode,
    })).sort((left, right) => left.label.localeCompare(right.label, i18n.language));
  }, [i18n.language]);

  const languageOptions = Object.values(SUPPORTED_LANGUAGES).map((language) => ({
    value: language,
    label: t(`common.languages.${language}`),
  }));

  const canSave = !isReadOnly && !isPending && (!account || form.formState.isDirty);

  return (
    <FormProvider {...form}>
      <form
        onSubmit={form.handleSubmit((companyDetails) => saveCompanyDetails(companyDetails))}
        noValidate
        data-testid={SETTINGS_PAGE_HANDLES.BILLING_COMPANY_FORM}
      >
        <SettingsSection
          title={t("tenantSubscription.company.title")}
          description={
            account?.isApproved
              ? t("tenantSubscription.company.approvedDescription")
              : t("tenantSubscription.company.description")
          }
          contentClassName="grid grid-cols-1 gap-mds-16 md:grid-cols-2"
          footer={
            <Button
              type="submit"
              disabled={!canSave}
              data-testid={SETTINGS_PAGE_HANDLES.BILLING_COMPANY_SAVE}
            >
              {t("common.button.save")}
            </Button>
          }
        >
          <CompanyDetailsTextField
            name="companyName"
            label={t("tenantSubscription.company.companyName")}
            autoComplete="organization"
          />
          <CompanyDetailsTextField
            name="taxId"
            label={t("tenantSubscription.company.taxId")}
            autoComplete="off"
          />
          <CompanyDetailsSelect
            name="countryCode"
            label={t("tenantSubscription.company.country")}
            placeholder={t("tenantSubscription.company.countryPlaceholder")}
            help={t("tenantSubscription.company.countryHelp")}
            options={countryOptions}
          />
          <CompanyDetailsTextField
            name="address"
            label={t("tenantSubscription.company.address")}
            autoComplete="street-address"
          />
          <CompanyDetailsTextField
            name="billingEmail"
            type="email"
            label={t("tenantSubscription.company.billingEmail")}
            help={t("tenantSubscription.company.billingEmailHelp")}
            autoComplete="email"
          />
          <CompanyDetailsSelect
            name="language"
            label={t("tenantSubscription.company.language")}
            help={t("tenantSubscription.company.languageHelp")}
            options={languageOptions}
          />
        </SettingsSection>
      </form>
    </FormProvider>
  );
}

function toSupportedLanguage(language: string): SupportedLanguages {
  const [baseLanguage] = language.toLowerCase().split("-");

  return isSupportedLanguage(baseLanguage) ? baseLanguage : SUPPORTED_LANGUAGES.EN;
}
