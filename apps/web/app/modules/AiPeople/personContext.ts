import { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";

import { personText, type PersonLabel } from "./personText";

import type { BindPersonReferenceBody, SearchPersonReferencesResponse } from "~/api/generated-api";

export type PersonSurface = BindPersonReferenceBody["surface"];
export type PersonChoice = SearchPersonReferencesResponse["data"][number];
export type PersonSelection = {
  scopeId: string;
  people: PersonLabel[];
  available: boolean;
  search: (query: string, signal: AbortSignal) => Promise<PersonChoice[]>;
  bind: (userId: string) => Promise<PersonLabel>;
};
export const PersonContext = createContext<PersonSelection | null>(null);
export const usePersonSelection = () => useContext(PersonContext);
export function usePersonDisplay(mentions?: PersonLabel[]) {
  const selection = usePersonSelection();
  const { t } = useTranslation();
  return (text: string) =>
    personText(text, mentions ?? selection?.people ?? [], t("aiPerson.unavailable")).visible;
}
