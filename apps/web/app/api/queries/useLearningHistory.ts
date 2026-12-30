import { useQuery } from "@tanstack/react-query";

import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";

import { ApiClient } from "../api-client";

export function useLearningHistory() {
  const language = useLanguageStore((state) => state.language);

  return useQuery({
    queryKey: ["learning-history", language],
    queryFn: async () => {
      const response = await ApiClient.api.courseControllerGetLearningHistory({ language });

      return response.data.data;
    },
    staleTime: 0,
  });
}
