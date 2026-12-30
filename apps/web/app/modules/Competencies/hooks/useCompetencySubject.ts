import { useState } from "react";
import { useTranslation } from "react-i18next";

import { useDownloadCompetenciesAttachment } from "~/api/mutations/useDownloadCompetenciesAttachment";

import { formatTrackNames } from "../utils/competenciesOverview.utils";
import {
  REQUIREMENT_FILTER_VALUES,
  getSubjectRequirements,
  getSubjectSummaryKey,
  matchesRequirementFilter,
} from "../utils/competencySubject.utils";

import type {
  CompetencyEvidenceDraft,
  CompetencyRevocationDraft,
  CompetencySubjectOptions,
} from "./competencies-hooks.types";
import type { RequirementFilter } from "../utils/competencySubject.utils";

export function useCompetencySubject({
  workspace,
  subjectId,
  userId,
  canManage = false,
  headerAction,
}: CompetencySubjectOptions) {
  const { t, i18n } = useTranslation();
  const { mutateAsync: download, isPending } = useDownloadCompetenciesAttachment();
  const [form, setForm] = useState<CompetencyEvidenceDraft | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [requirementFilter, setRequirementFilter] = useState<RequirementFilter>(
    REQUIREMENT_FILTER_VALUES.ALL,
  );
  const [revocation, setRevocation] = useState<CompetencyRevocationDraft | null>(null);
  const assessment = workspace.assessment;
  const standings = workspace.standings;
  const records = workspace.evidence;
  const personName = workspace.person?.name ?? t("competencies.archivedAccount");
  const trackNames = formatTrackNames(workspace.tracks);
  const summaryMessage = t(getSubjectSummaryKey(assessment));
  const { activeDefinitions, canInspectCompetencies, hasNoTrack, requirementRows } =
    getSubjectRequirements(workspace, userId, canManage);
  const visibleRequirementRows = requirementRows.filter((row) =>
    matchesRequirementFilter(row, requirementFilter),
  );

  return {
    t,
    i18n,
    download,
    isPending,
    form,
    setForm,
    selectedId,
    setSelectedId,
    requirementFilter,
    setRequirementFilter,
    revocation,
    setRevocation,
    assessment,
    standings,
    records,
    personName,
    profilePictureUrl: workspace.person?.profilePictureUrl ?? null,
    trackNames,
    summaryMessage,
    activeDefinitions,
    canInspectCompetencies,
    hasNoTrack,
    requirementRows,
    visibleRequirementRows,
    workspace,
    subjectId,
    userId,
    canManage,
    headerAction,
  };
}
