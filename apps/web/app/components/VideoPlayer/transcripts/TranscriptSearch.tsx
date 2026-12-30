import { Search } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Input } from "~/components/ui/input";

export function TranscriptSearch({
  value,
  onChange,
}: {
  value: string;
  onChange: (query: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-mds-text-muted"
        aria-hidden
      />
      <Input
        type="search"
        fieldSize="sm"
        className="pl-9"
        placeholder={t("videoText.search")}
        aria-label={t("videoText.search")}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export const timestampClassName =
  "shrink-0 rounded-mds-field-sm bg-primary-50 px-2 py-1 text-xs font-semibold tabular-nums leading-4 text-primary-700";
