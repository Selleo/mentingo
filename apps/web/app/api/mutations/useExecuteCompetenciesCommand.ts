import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { useToast } from "~/components/ui/use-toast";
import {
  getCompetenciesSuccessMessageKey,
  getCompetenciesFailureMessageKey,
} from "~/modules/Competencies/utils/competenciesNotifications.utils";
import { editCompetencyCommand } from "~/modules/LiveCreators/competencyDraft";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";

import { ApiClient } from "../api-client";
import { queryClient } from "../queryClient";
import { getTranslatedApiErrorMessage } from "../utils/getTranslatedApiErrorMessage";

export function useExecuteCompetenciesCommand() {
  const session = useLiveCreator();
  const { t } = useTranslation();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (
      body: Parameters<typeof ApiClient.api.competenciesControllerExecuteCompetenciesCommand>[0],
    ) => {
      if (session) {
        const { id, edit } = editCompetencyCommand(body, session.snapshot.items, () =>
          crypto.randomUUID(),
        );
        await session.edit(edit);
        return { id };
      }
      return (await ApiClient.api.competenciesControllerExecuteCompetenciesCommand(body)).data.data;
    },
    onSuccess: async (_data, command) => {
      if (session) return;
      await queryClient.invalidateQueries({ queryKey: ["competencies"] });
      toast({ description: t(getCompetenciesSuccessMessageKey(command)) });
    },
    onError: (error, command) =>
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t(getCompetenciesFailureMessageKey(command)),
          {
            allowUntranslatedMessage: false,
          },
        ),
      }),
  });
}
