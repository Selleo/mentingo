import { CompetenciesPersonAvatar } from "./CompetenciesPersonAvatar";

import type { CompetencySubjectModel } from "../hooks/competencies-hook-models.types";

type CompetencySubjectHeaderProps = Pick<
  CompetencySubjectModel,
  "personName" | "profilePictureUrl" | "trackNames" | "summaryMessage" | "headerAction"
>;

export function CompetencySubjectHeader({
  personName,
  profilePictureUrl,
  trackNames,
  summaryMessage,
  headerAction,
}: CompetencySubjectHeaderProps) {
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-mds-card border border-mds-border bg-mds-bg-surface p-5 shadow-sm sm:p-6">
      <CompetenciesPersonAvatar
        name={personName}
        profilePictureUrl={profilePictureUrl}
        className="size-12"
      />
      <div className="min-w-0 flex-1">
        <h2 className="h6 text-neutral-950">{personName}</h2>
        <p className="body-sm mt-0.5 text-neutral-800">
          {trackNames && <span className="body-sm-md text-neutral-950">{trackNames} · </span>}
          {summaryMessage}
        </p>
      </div>
      {headerAction && <div className="w-full sm:w-64">{headerAction}</div>}
    </div>
  );
}
