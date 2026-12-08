import { useSearchParams } from "@remix-run/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { SearchInput } from "~/components/SearchInput/SearchInput";
import { useDebounce } from "~/hooks/useDebounce";
import { useSentSearchAcknowledgments } from "~/hooks/useSentSearchAcknowledgments";
import { cn } from "~/lib/utils";

import { LEARNING_PATHS_PAGE_HANDLES } from "../../../../e2e/data/learning-paths/handles";

type LearningPathsSearchInputProps = {
  wrapperClassName?: string;
};

export function LearningPathsSearchInput({ wrapperClassName }: LearningPathsSearchInputProps) {
  const { t } = useTranslation();

  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = searchParams.get("searchQuery") ?? "";

  const [value, setValue] = useState(searchQuery);
  const debouncedValue = useDebounce(value, 300);

  const isHydratingFromUrlRef = useRef(false);
  const { rememberSentSearch, isAcknowledgingSentSearch } = useSentSearchAcknowledgments<string>();

  useEffect(() => {
    if (isAcknowledgingSentSearch(searchQuery)) return;

    isHydratingFromUrlRef.current = true;

    setValue(searchQuery);
  }, [searchQuery, isAcknowledgingSentSearch]);

  useEffect(() => {
    if (debouncedValue !== value) return;

    if (isHydratingFromUrlRef.current) {
      isHydratingFromUrlRef.current = false;
      return;
    }

    const nextSearchQuery = debouncedValue.trim();

    if (nextSearchQuery === searchQuery) return;

    const nextParams = new URLSearchParams(searchParams);

    if (nextSearchQuery) {
      nextParams.set("searchQuery", nextSearchQuery);
    } else {
      nextParams.delete("searchQuery");
    }

    rememberSentSearch(nextSearchQuery);
    setSearchParams(nextParams, { replace: true });
  }, [debouncedValue, searchParams, searchQuery, setSearchParams, value, rememberSentSearch]);

  return (
    <SearchInput
      data-testid={LEARNING_PATHS_PAGE_HANDLES.SEARCH_INPUT}
      value={value}
      clearable
      fieldSize="sm"
      wrapperClassName={cn("w-full max-w-lg", wrapperClassName)}
      placeholder={t("learningPathsView.searchPlaceholder")}
      onChange={(event) => {
        isHydratingFromUrlRef.current = false;
        setValue(event.target.value);
      }}
    />
  );
}
