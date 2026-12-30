import { CompetenciesEmpty } from "../CompetenciesStates";
import { useCompetencySubject } from "../hooks/useCompetencySubject";

import { CompetenciesSelect } from "./CompetenciesSelect";
import { CompetencyEvidenceForm } from "./CompetencyEvidenceForm";
import { CompetencyRequirementList } from "./CompetencyRequirementList";
import { CompetencyRevocationForm } from "./CompetencyRevocationForm";
import { CompetencySubjectDetails } from "./CompetencySubjectDetails";
import { CompetencySubjectHeader } from "./CompetencySubjectHeader";
import { CompetencySubjectKpis } from "./CompetencySubjectKpis";

import type { CompetencySubjectOptions } from "../hooks/competencies-hooks.types";

export type CompetencySubjectProps = CompetencySubjectOptions & {
  /** The learner's own page already names them, so only their profiles are shown on top. */
  isOwnPage?: boolean;
};

export function CompetencySubject({
  workspace,
  subjectId,
  userId,
  canManage = false,
  headerAction,
  isOwnPage = false,
}: CompetencySubjectProps) {
  const {
    t,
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
    personName,
    profilePictureUrl,
    trackNames,
    summaryMessage,
    activeDefinitions,
    canInspectCompetencies,
    hasNoTrack,
    requirementRows,
    visibleRequirementRows,
  } = useCompetencySubject({ workspace, subjectId, userId, canManage, headerAction });
  return (
    <div className="flex flex-col gap-mds-24">
      {isOwnPage && trackNames && (
        <p className="body-sm text-mds-text-body">
          {t("competencies.assignedTrack")}:{" "}
          <span className="body-sm-md text-mds-text">{trackNames}</span>
        </p>
      )}
      {!isOwnPage && (
        <CompetencySubjectHeader
          personName={personName}
          profilePictureUrl={profilePictureUrl}
          trackNames={trackNames}
          summaryMessage={summaryMessage}
          headerAction={headerAction}
        />
      )}
      {hasNoTrack && canInspectCompetencies && activeDefinitions.length > 0 && (
        <div className="max-w-sm">
          <CompetenciesSelect
            label={t("competencies.inspectCompetency")}
            hideLabel
            value=""
            emptyLabel={t("competencies.inspectCompetency")}
            options={activeDefinitions.map((definition) => ({
              value: definition.id,
              label: definition.name,
            }))}
            onChange={setSelectedId}
          />
        </div>
      )}
      {hasNoTrack && (
        <CompetenciesEmpty
          title={t("competencies.employee.noTrackTitle")}
          message={t(
            subjectId === userId
              ? "competencies.employee.noTrackSelf"
              : "competencies.employee.noTrackOther",
          )}
        />
      )}
      {!hasNoTrack && (
        <>
          <CompetencySubjectKpis
            assessment={assessment}
            requirementRows={requirementRows}
            workspace={workspace}
          />
          <CompetencyRequirementList
            setSelectedId={setSelectedId}
            requirementFilter={requirementFilter}
            setRequirementFilter={setRequirementFilter}
            requirementRows={requirementRows}
            visibleRequirementRows={visibleRequirementRows}
            workspace={workspace}
          />
        </>
      )}
      <CompetencySubjectDetails
        download={download}
        isPending={isPending}
        setForm={setForm}
        selectedId={selectedId}
        setSelectedId={setSelectedId}
        setRevocation={setRevocation}
        activeDefinitions={activeDefinitions}
        workspace={workspace}
        subjectId={subjectId}
        userId={userId}
        canManage={canManage}
      />
      {form && (
        <CompetencyEvidenceForm
          competency={form.competency}
          subjectId={subjectId}
          recognition={form.recognition}
          condition={form.condition}
          onClose={() => setForm(null)}
        />
      )}
      {revocation && (
        <CompetencyRevocationForm
          competency={revocation.competency}
          conditions={revocation.conditions}
          subjectId={subjectId}
          onClose={() => setRevocation(null)}
        />
      )}
    </div>
  );
}

export { CompetencyConditionOverride } from "./CompetencyConditionOverride";
