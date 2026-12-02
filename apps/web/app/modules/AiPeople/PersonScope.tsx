import { useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { useCurrentUser } from "~/api/queries/useCurrentUser";

import { PersonContext, type PersonSurface } from "./personContext";

import type { PersonLabel } from "./personText";
import type { ReactNode } from "react";

export function PersonScope({
  surface,
  scopeId,
  children,
}: {
  surface: PersonSurface;
  scopeId: string;
  children: ReactNode;
}) {
  const { data: actor } = useCurrentUser();
  const client = useQueryClient();
  const cacheKey = [
    "ai-person-references",
    typeof window === "undefined" ? "" : window.location.origin,
    actor?.id,
    actor?.supportContext?.targetTenantId,
    surface,
    scopeId,
  ];
  const known = useQuery({
    queryKey: cacheKey,
    enabled: !!actor && !!scopeId,
    retry: false,
    queryFn: async ({ signal }) =>
      (
        await ApiClient.api.aiPersonReferencesControllerListPersonReferences(
          { surface, scopeId },
          { signal },
        )
      ).data.data,
  });
  return (
    <PersonContext.Provider
      key={JSON.stringify(cacheKey)}
      value={{
        scopeId,
        people: known.isError ? [] : (known.data ?? []),
        available: known.isSuccess,
        search: async (query, signal) =>
          (
            await ApiClient.api.aiPersonReferencesControllerSearchPersonReferences(
              { surface, query },
              { signal },
            )
          ).data.data,
        bind: async (userId) => {
          const result = (
            await ApiClient.api.aiPersonReferencesControllerBindPersonReference({
              surface,
              scopeId,
              userId,
            })
          ).data.data;
          client.setQueryData<PersonLabel[]>(cacheKey, (previous) => [
            ...(previous ?? []).filter((person) => person.ref !== result.ref),
            result,
          ]);
          return result;
        },
      }}
    >
      {children}
    </PersonContext.Provider>
  );
}
