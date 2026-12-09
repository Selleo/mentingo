import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { useGroupsQuery } from "~/api/queries/admin/useGroups";
import { useAllUsers } from "~/api/queries/useUsers";
import MultipleSelector from "~/components/ui/multiselect";
import { useDebounce } from "~/hooks/useDebounce";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import type { Option } from "~/components/ui/multiselect";

const AUDIENCE_SEARCH_PAGE_SIZE = 20;

type AudiencePickerProps = {
  value: Option[];
  onChange: (options: Option[]) => void;
};

type AudienceMultiSelectProps = AudiencePickerProps & {
  options: Option[];
  isLoading: boolean;
  label: string;
  placeholder: string;
  onSearchPhraseChange: (searchPhrase: string) => void;
};

export const formatAudienceUserLabel = (user: { fullName: string | null; email: string }) =>
  user.fullName ? `${user.fullName} (${user.email})` : user.email;

export function CalendarSubscriptionGroupPicker({ value, onChange }: AudiencePickerProps) {
  const { t } = useTranslation();
  const language = useLanguageStore((state) => state.language);
  const [searchPhrase, setSearchPhrase] = useState("");
  const debouncedSearchPhrase = useDebounce(searchPhrase);
  const { data: groups = [], isFetching } = useGroupsQuery({
    name: debouncedSearchPhrase || undefined,
    language,
  });

  const groupOptions = useMemo(
    () => groups.map((group) => ({ value: group.id, label: group.name })),
    [groups],
  );

  return (
    <AudienceMultiSelect
      value={value}
      onChange={onChange}
      options={groupOptions}
      isLoading={isFetching}
      label={t("calendarSubscription.form.groups")}
      placeholder={t("calendarSubscription.form.groupsPlaceholder")}
      onSearchPhraseChange={setSearchPhrase}
    />
  );
}

export function CalendarSubscriptionUserPicker({ value, onChange }: AudiencePickerProps) {
  const { t } = useTranslation();
  const [searchPhrase, setSearchPhrase] = useState("");
  const debouncedSearchPhrase = useDebounce(searchPhrase);
  const { data: usersResponse, isFetching } = useAllUsers({
    keyword: debouncedSearchPhrase || undefined,
    archived: false,
    perPage: AUDIENCE_SEARCH_PAGE_SIZE,
  });

  const userOptions = useMemo(
    () =>
      (usersResponse?.data ?? []).map((user) => ({
        value: user.id,
        label: formatAudienceUserLabel({
          fullName: `${user.firstName} ${user.lastName}`.trim() || null,
          email: user.email,
        }),
      })),
    [usersResponse],
  );

  return (
    <AudienceMultiSelect
      value={value}
      onChange={onChange}
      options={userOptions}
      isLoading={isFetching}
      label={t("calendarSubscription.form.users")}
      placeholder={t("calendarSubscription.form.usersPlaceholder")}
      onSearchPhraseChange={setSearchPhrase}
    />
  );
}

function AudienceMultiSelect({
  value,
  onChange,
  options,
  isLoading,
  label,
  placeholder,
  onSearchPhraseChange,
}: AudienceMultiSelectProps) {
  const { t } = useTranslation();

  return (
    <MultipleSelector
      value={value}
      onChange={onChange}
      options={options}
      placeholder={placeholder}
      checkbox={false}
      hidePlaceholderWhenSelected
      hideClearAllButton
      emptyIndicator={
        <p className="py-mds-12 text-center text-mds-body-sm text-mds-text-muted">
          {isLoading
            ? t("calendarSubscription.form.searching")
            : t("calendarSubscription.form.noResults")}
        </p>
      }
      commandProps={{ label, shouldFilter: false }}
      className="flex min-h-mds-control-height-md w-full items-center rounded-mds-field border-mds-border-strong bg-mds-bg-field px-mds-16 py-1 hover:border-mds-text-body focus-within:border-mds-focus-ring focus-within:ring-1 focus-within:ring-mds-focus-ring"
      badgeClassName="bg-accent text-accent-foreground text-sm hover:bg-accent"
      inputProps={{
        className:
          "w-full outline-none py-0 body-base text-mds-text placeholder:text-mds-text-placeholder",
        onValueChange: onSearchPhraseChange,
      }}
    />
  );
}
