import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { SETTINGS_PAGE_HANDLES } from "../../../../../../e2e/data/settings/handles";

import { BillingCheckbox } from "./BillingCheckbox";

import type { LegalDocument } from "./billing.types";
import type { StartSubscriptionCheckoutBody } from "~/api/generated-api";

type Confirmation = Omit<StartSubscriptionCheckoutBody["confirmation"], "expectedGrossMinor">;

type PurchaseConfirmationProps = {
  legalDocuments: LegalDocument[];
  /** Receives null until everything required is confirmed. */
  onChange: (confirmation: Confirmation | null) => void;
};

export function PurchaseConfirmation({ legalDocuments, onChange }: PurchaseConfirmationProps) {
  const { t } = useTranslation();
  const [acceptedDocuments, setAcceptedDocuments] = useState<string[]>([]);
  const [isSoleTrader, setIsSoleTrader] = useState(false);
  const [requestsEarlyStart, setRequestsEarlyStart] = useState(false);
  const [isProfessionalPurchase, setIsProfessionalPurchase] = useState(false);

  useEffect(() => {
    const hasAcceptedAll =
      legalDocuments.length > 0 &&
      legalDocuments.every((document) => acceptedDocuments.includes(toDocumentKey(document)));
    const isConfirmed = hasAcceptedAll && (!isSoleTrader || requestsEarlyStart);

    onChange(
      isConfirmed
        ? {
            acceptedDocuments: legalDocuments.map(({ sha256 }) => sha256),
            soleTrader: isSoleTrader ? { requestsEarlyStart: true, isProfessionalPurchase } : null,
          }
        : null,
    );
  }, [
    acceptedDocuments,
    isProfessionalPurchase,
    isSoleTrader,
    legalDocuments,
    onChange,
    requestsEarlyStart,
  ]);

  return (
    <div className="flex flex-col gap-mds-16">
      {legalDocuments.map((document) => (
        <BillingCheckbox
          key={document.kind}
          id={`billing-document-${document.kind}`}
          checked={acceptedDocuments.includes(toDocumentKey(document))}
          onCheckedChange={(isChecked) =>
            setAcceptedDocuments((currentlyAccepted) =>
              isChecked
                ? [...currentlyAccepted, toDocumentKey(document)]
                : currentlyAccepted.filter((key) => key !== toDocumentKey(document)),
            )
          }
          testId={SETTINGS_PAGE_HANDLES.billingDocument(document.kind)}
        >
          {t("tenantSubscription.confirmation.accept")}{" "}
          <a
            href={document.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-primary-700 underline"
          >
            {t(`tenantSubscription.confirmation.documents.${document.kind}`)} ({document.version})
          </a>
        </BillingCheckbox>
      ))}

      <BillingCheckbox
        id="billing-sole-trader"
        checked={isSoleTrader}
        onCheckedChange={setIsSoleTrader}
        testId={SETTINGS_PAGE_HANDLES.BILLING_SOLE_TRADER}
      >
        {t("tenantSubscription.confirmation.soleTrader")}
      </BillingCheckbox>

      {isSoleTrader && (
        <div className="flex flex-col gap-mds-16 pl-mds-32">
          <BillingCheckbox
            id="billing-early-start"
            checked={requestsEarlyStart}
            onCheckedChange={setRequestsEarlyStart}
            testId={SETTINGS_PAGE_HANDLES.BILLING_EARLY_START}
          >
            {t("tenantSubscription.confirmation.earlyStart")}
          </BillingCheckbox>
          <BillingCheckbox
            id="billing-professional-purchase"
            checked={isProfessionalPurchase}
            onCheckedChange={setIsProfessionalPurchase}
            testId={SETTINGS_PAGE_HANDLES.BILLING_PROFESSIONAL_PURCHASE}
          >
            {t("tenantSubscription.confirmation.professionalPurchase")}
          </BillingCheckbox>
        </div>
      )}
    </div>
  );
}

/** Includes the content's hash, so a new version has to be accepted again. */
const toDocumentKey = ({ kind, sha256 }: LegalDocument) => `${kind}:${sha256}`;
