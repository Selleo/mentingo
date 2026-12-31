import type { LucideIcon } from "lucide-react";

type BillingTermsProps = {
  terms: { icon: LucideIcon; text: string }[];
};

export function BillingTerms({ terms }: BillingTermsProps) {
  return (
    <ul className="flex flex-col gap-mds-12">
      {terms.map(({ icon: TermIcon, text }) => (
        <li key={text} className="flex items-start gap-mds-12 text-sm leading-5 text-mds-text">
          <TermIcon className="mt-0.5 size-4 shrink-0 text-primary-700" aria-hidden="true" />
          {text}
        </li>
      ))}
    </ul>
  );
}
