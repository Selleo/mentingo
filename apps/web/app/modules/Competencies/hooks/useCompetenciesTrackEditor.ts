import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useExecuteCompetenciesCommand } from "~/api/mutations/useExecuteCompetenciesCommand";
import { useCompetencyCatalog } from "~/api/queries/useCompetencyCatalog";
import { useLiveCreator } from "~/modules/LiveCreators/liveCreatorContext";
import { useLiveDraftForm } from "~/modules/LiveCreators/useLiveDraftForm";

import { SELECTED_RECORDS_PAGE } from "../utils/competenciesPicker.utils";

import type { CompetenciesTrackEditorOptions } from "./competencies-hooks.types";
import type {
  CompetencyCatalogItem,
  CompetencyInput,
  CompetencyTrackInput,
  CompetencyRequirementOption,
} from "../competencies.types";
import type { FormEvent } from "react";

export function useCompetenciesTrackEditor({ track, close }: CompetenciesTrackEditorOptions) {
  const { t } = useTranslation();
  const { mutateAsync: execute, isPending } = useExecuteCompetenciesCommand();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [competencyEditorOpen, setCompetencyEditorOpen] = useState(false);
  const assigned = Boolean(track?.assignedPeopleCount);
  const savedRequirementIds = (track?.requirements ?? []).map(
    (requirement) => requirement.competencyId,
  );
  const savedRequirements = useCompetencyCatalog(
    { ...SELECTED_RECORDS_PAGE, ids: savedRequirementIds },
    savedRequirementIds.length > 0,
  );
  const [pickedCompetencies, setPickedCompetencies] = useState<CompetencyRequirementOption[]>([]);
  const catalog = [...pickedCompetencies, ...(savedRequirements.data?.data ?? [])];
  const isResolvingRequirements = savedRequirements.isPending && savedRequirements.isFetching;
  const session = useLiveCreator();
  const initialDraft: CompetencyTrackInput = {
    name: track?.name ?? "",
    description: track?.description ?? "",
    requirements: (track?.requirements ?? []).map(({ competencyId, levelId }) => ({
      competencyId,
      levelId,
    })),
  };
  const [value, setValue] = useLiveDraftForm(
    () => initialDraft,
    session && track ? initialDraft : undefined,
  );
  const isAvailableCompetency = (item: CompetencyCatalogItem) =>
    item.levels.length > 0 &&
    !value.requirements.some((requirement) => requirement.competencyId === item.id);

  const saveTrackDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (event.target !== event.currentTarget || competencyEditorOpen || isPending) return;
    try {
      await execute({
        operation: "save_track",
        id: track?.id,
        revision: track?.revision,
        value,
      });
      close();
    } catch {
      /* Retain the draft. */
    }
  };

  const addRequirement = (competencyId: string, competency?: CompetencyRequirementOption) => {
    if (!competency?.levels[0]) return;
    const levelId = competency.levels[0].id;
    setPickedCompetencies((current) => [competency, ...current]);
    setValue((current) => ({
      ...current,
      requirements: [...current.requirements, { competencyId, levelId }],
    }));
  };
  const saveCompetency = async (draft: CompetencyInput) => {
    const { id } = await execute({ operation: "save_competency", value: draft });
    addRequirement(id, { ...draft, id, categoryName: null, archived: false });
  };
  const removeRequirement = (competencyId: string) =>
    setValue((current) => ({
      ...current,
      requirements: current.requirements.filter((item) => item.competencyId !== competencyId),
    }));
  const updateRequirementLevel = (competencyId: string, levelId: string) =>
    setValue((current) => ({
      ...current,
      requirements: current.requirements.map((item) =>
        item.competencyId === competencyId ? { ...item, levelId } : item,
      ),
    }));

  return {
    competencyEditorOpen,
    setCompetencyEditorOpen,
    saveCompetency,
    t,
    execute,
    isPending,
    confirmDelete,
    setConfirmDelete,
    assigned,
    catalog,
    isResolvingRequirements,
    value,
    setValue,
    isAvailableCompetency,
    track,
    close,
    saveTrackDraft,
    addRequirement,
    removeRequirement,
    updateRequirementLevel,
  };
}
