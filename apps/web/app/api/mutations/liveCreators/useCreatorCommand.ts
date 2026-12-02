import { useMutation } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";
import { sessionKey } from "~/api/queries/liveCreators/keys";
import { creatorSnapshot } from "~/api/queries/liveCreators/response";
import { queryClient } from "~/api/queryClient";

import type {
  LiveCreatorDomain,
  LiveCreatorSnapshot,
} from "~/modules/LiveCreators/liveCreator.types";

export function useCreatorCommand(domain: LiveCreatorDomain, id: string) {
  const key = sessionKey(domain, id);
  return useMutation({
    mutationFn: async (
      input: Parameters<typeof ApiClient.api.liveCreatorsControllerSendCreatorCommand>[2],
    ) =>
      creatorSnapshot(
        (await ApiClient.api.liveCreatorsControllerSendCreatorCommand(domain, id, input)).data.data,
      ),
    onSuccess: (next) =>
      queryClient.setQueryData<LiveCreatorSnapshot>(key, (current) =>
        current && current.sequence > next.sequence ? current : next,
      ),
    onError: () => queryClient.invalidateQueries({ queryKey: key, exact: true }),
  });
}
