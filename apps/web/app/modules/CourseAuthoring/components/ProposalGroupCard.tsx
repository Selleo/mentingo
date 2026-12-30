import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  FilePenLine,
  ListTree,
  LoaderCircle,
  Undo2,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

import { appendedOutlineRows } from "../courseAuthoring.records";
import {
  AUTHORING_OPERATION_TYPE,
  PROPOSAL_APPLICATION_STATUS,
  PROPOSAL_DECISION,
  REVIEW_CHANGE_KIND,
} from "../review/curriculumReview.constants";
import { ReviewKindBadge } from "../review/ReviewChangeBadge";

import type { ProposalApplicationStatus } from "./ProposalReview";
import type { MediaBlockerKey } from "../authoringMediaReadiness";
import type {
  AuthoringOperation,
  CourseContext,
  OutlineChapter,
  ProposalView,
} from "../courseAuthoring.types";
import type { ChangedKind } from "../review/curriculumReview.types";

export const CHANGE_SET_STATE = {
  READY: "ready",
  OUTLINE_READY: "outlineReady",
  OUTLINE_APPROVED: "outlineApproved",
  APPROVED_NOT_APPLIED: "approvedNotApplied",
  APPLYING: "applying",
  APPLIED: "applied",
  FAILED: "failed",
  CONFLICT: "conflict",
  DISCARDED: "discarded",
  REVISING: "revising",
  GENERATING: "generating",
} as const;

type ChangeSetState = (typeof CHANGE_SET_STATE)[keyof typeof CHANGE_SET_STATE];

type Props = {
  requestId: string;
  proposals: ProposalView[];
  courseChapters?: CourseContext["chapters"];
  busy?: boolean;
  generationPending?: boolean;
  onReview?: (focusProposalId?: string) => void;
  onDiscard?: () => void;
  targetLabelById?: Record<string, string>;
  applicationStatusByProposalId?: Record<string, ProposalApplicationStatus>;
  onRetryApply?: () => void;
  retryDisabled?: boolean;
  mediaBlockerKey?: MediaBlockerKey;
};

const VISIBLE_ROWS = 4;
const VISIBLE_CARD_ROWS = 3;
const VISIBLE_OUTLINE_LESSONS = 4;
const emptyStatuses: Record<string, ProposalApplicationStatus> = {};

const operationKind = (type: string): ChangedKind =>
  match(type)
    .with(
      AUTHORING_OPERATION_TYPE.COURSE_CREATE,
      AUTHORING_OPERATION_TYPE.LESSON_CREATE,
      AUTHORING_OPERATION_TYPE.COURSE_LESSON_CREATE,
      AUTHORING_OPERATION_TYPE.CHAPTER_CREATE,
      () => REVIEW_CHANGE_KIND.ADDED,
    )
    .with(
      AUTHORING_OPERATION_TYPE.LESSON_DELETE,
      AUTHORING_OPERATION_TYPE.CHAPTER_DELETE,
      () => REVIEW_CHANGE_KIND.REMOVED,
    )
    .with(
      AUTHORING_OPERATION_TYPE.LESSON_REORDER,
      AUTHORING_OPERATION_TYPE.CHAPTER_REORDER,
      () => REVIEW_CHANGE_KIND.MOVED,
    )
    .otherwise(() => REVIEW_CHANGE_KIND.EDITED);

const COURSE_LEVEL_TYPES = new Set<string>([
  AUTHORING_OPERATION_TYPE.COURSE_CREATE,
  AUTHORING_OPERATION_TYPE.COURSE_METADATA_UPDATE,
  AUTHORING_OPERATION_TYPE.COURSE_SETTINGS_UPDATE,
]);

type ChangeRow = {
  key: string;
  proposalId: string;
  kind: ChangedKind;
  label: string;
  detail: string | null;
};

const STATE_ICON: Record<ChangeSetState, typeof CircleCheck> = {
  [CHANGE_SET_STATE.READY]: FilePenLine,
  [CHANGE_SET_STATE.OUTLINE_READY]: ListTree,
  [CHANGE_SET_STATE.OUTLINE_APPROVED]: ListTree,
  [CHANGE_SET_STATE.APPROVED_NOT_APPLIED]: FilePenLine,
  [CHANGE_SET_STATE.APPLYING]: LoaderCircle,
  [CHANGE_SET_STATE.APPLIED]: CircleCheck,
  [CHANGE_SET_STATE.FAILED]: CircleAlert,
  [CHANGE_SET_STATE.CONFLICT]: CircleAlert,
  [CHANGE_SET_STATE.DISCARDED]: Undo2,
  [CHANGE_SET_STATE.REVISING]: Undo2,
  [CHANGE_SET_STATE.GENERATING]: LoaderCircle,
};

const STATE_TONE: Record<ChangeSetState, string> = {
  [CHANGE_SET_STATE.READY]: "text-primary-700",
  [CHANGE_SET_STATE.OUTLINE_READY]: "text-primary-700",
  [CHANGE_SET_STATE.OUTLINE_APPROVED]: "text-success-700",
  [CHANGE_SET_STATE.APPROVED_NOT_APPLIED]: "text-warning-800",
  [CHANGE_SET_STATE.APPLYING]: "text-primary-700",
  [CHANGE_SET_STATE.APPLIED]: "text-success-700",
  [CHANGE_SET_STATE.FAILED]: "text-error-700",
  [CHANGE_SET_STATE.CONFLICT]: "text-error-700",
  [CHANGE_SET_STATE.DISCARDED]: "text-neutral-500",
  [CHANGE_SET_STATE.REVISING]: "text-primary-700",
  [CHANGE_SET_STATE.GENERATING]: "text-primary-700",
};

export const ProposalGroup = ({
  requestId,
  proposals,
  courseChapters,
  busy,
  generationPending = false,
  onReview,
  onDiscard,
  targetLabelById = {},
  applicationStatusByProposalId = emptyStatuses,
  onRetryApply,
  retryDisabled,
  mediaBlockerKey,
}: Props) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const statusOf = (proposal: ProposalView): ProposalApplicationStatus | null =>
    applicationStatusByProposalId[proposal.id] ??
    (proposal.decision === PROPOSAL_DECISION.APPLIED ? PROPOSAL_APPLICATION_STATUS.APPLIED : null);
  const statuses = proposals.map(statusOf);
  const isOutline = (proposal: ProposalView) =>
    proposal.outline !== null && proposal.operations.length === 0;
  const pending = proposals.filter(
    (proposal) =>
      proposal.decision === PROPOSAL_DECISION.PENDING &&
      statusOf(proposal) !== PROPOSAL_APPLICATION_STATUS.APPLIED,
  );
  const approvedNotApplied = proposals.filter(
    (proposal) =>
      proposal.decision === PROPOSAL_DECISION.ACCEPTED &&
      proposal.operations.length > 0 &&
      statusOf(proposal) === null,
  );

  const liveProposals = proposals.filter(
    (proposal) =>
      proposal.decision !== PROPOSAL_DECISION.REJECTED &&
      proposal.decision !== PROPOSAL_DECISION.SUPERSEDED,
  );
  // Lesson planning runs under the outline's request, so it must not relabel an approved outline.
  const approvedOutlineOnly =
    liveProposals.length > 0 &&
    liveProposals.every(
      (proposal) => proposal.decision === PROPOSAL_DECISION.ACCEPTED && isOutline(proposal),
    );

  const state: ChangeSetState = (() => {
    if (approvedOutlineOnly) return CHANGE_SET_STATE.OUTLINE_APPROVED;
    if (generationPending) return CHANGE_SET_STATE.GENERATING;
    if (
      statuses.some(
        (status) =>
          status === PROPOSAL_APPLICATION_STATUS.APPLYING ||
          status === PROPOSAL_APPLICATION_STATUS.SYNCHRONIZING,
      )
    )
      return CHANGE_SET_STATE.APPLYING;
    if (statuses.includes(PROPOSAL_APPLICATION_STATUS.CONFLICT)) return CHANGE_SET_STATE.CONFLICT;
    if (statuses.includes(PROPOSAL_APPLICATION_STATUS.FAILED)) return CHANGE_SET_STATE.FAILED;
    if (pending.length > 0)
      return pending.every(isOutline) ? CHANGE_SET_STATE.OUTLINE_READY : CHANGE_SET_STATE.READY;
    if (approvedNotApplied.length > 0) return CHANGE_SET_STATE.APPROVED_NOT_APPLIED;
    if (statuses.includes(PROPOSAL_APPLICATION_STATUS.APPLIED)) return CHANGE_SET_STATE.APPLIED;
    if (proposals.some((proposal) => proposal.decision === PROPOSAL_DECISION.ACCEPTED))
      return CHANGE_SET_STATE.OUTLINE_APPROVED;
    if (proposals.some((proposal) => proposal.decision === PROPOSAL_DECISION.SUPERSEDED))
      return CHANGE_SET_STATE.REVISING;
    return CHANGE_SET_STATE.DISCARDED;
  })();

  const rowSource = match(state)
    .with(
      CHANGE_SET_STATE.READY,
      CHANGE_SET_STATE.OUTLINE_READY,
      CHANGE_SET_STATE.GENERATING,
      () => pending,
    )
    .with(CHANGE_SET_STATE.APPROVED_NOT_APPLIED, () => approvedNotApplied)
    .with(CHANGE_SET_STATE.APPLIED, () =>
      proposals.filter((proposal) => statusOf(proposal) === PROPOSAL_APPLICATION_STATUS.APPLIED),
    )
    .with(CHANGE_SET_STATE.DISCARDED, () => proposals)
    .otherwise(() =>
      proposals.filter((proposal) => proposal.decision !== PROPOSAL_DECISION.REJECTED),
    );

  const courseTitleChange = (operation: AuthoringOperation) =>
    (operation.type === AUTHORING_OPERATION_TYPE.COURSE_CREATE ||
      operation.type === AUTHORING_OPERATION_TYPE.COURSE_METADATA_UPDATE) &&
    typeof operation.payload.title === "string"
      ? operation.payload.title
      : null;

  const rowFor = (proposal: ProposalView, operation: AuthoringOperation): ChangeRow => {
    const kind = operationKind(operation.type);
    const newTitle = courseTitleChange(operation);
    if (newTitle) {
      const currentTitle = targetLabelById[operation.targetId];
      return {
        key: `${kind}:course-title`,
        proposalId: proposal.id,
        kind,
        label: t("courseAuthoring.reviewMode.courseTitle"),
        detail:
          currentTitle && currentTitle !== newTitle ? `${currentTitle} → ${newTitle}` : newTitle,
      };
    }
    if (COURSE_LEVEL_TYPES.has(operation.type)) {
      return {
        key: `${kind}:course`,
        proposalId: proposal.id,
        kind,
        label: t("courseAuthoring.reviewMode.courseDetails"),
        detail: null,
      };
    }
    const title = typeof operation.payload.title === "string" ? operation.payload.title : null;
    const label =
      targetLabelById[operation.targetId] ||
      title ||
      proposal.summary ||
      t("courseAuthoring.review.unknownChange");
    return {
      key: `${kind}:${operation.targetId || operation.operationId}`,
      proposalId: proposal.id,
      kind,
      label,
      detail: title && title !== label ? title : null,
    };
  };

  const rows: ChangeRow[] = [];
  const additions = appendedOutlineRows(rowSource, courseChapters);
  const outlineChapters: Array<{
    proposalId: string;
    chapter: OutlineChapter;
    chapterNumber?: number;
    firstLessonNumber?: number;
  }> = additions ?? [];
  const seen = new Set<string>();
  const addRow = (row: ChangeRow) => {
    if (seen.has(row.key)) return;
    seen.add(row.key);
    rows.push(row);
  };
  rowSource.forEach((proposal) => {
    if (proposal.operations.length === 0) {
      if (additions) return;
      proposal.outline?.forEach((chapter) =>
        outlineChapters.push({ proposalId: proposal.id, chapter }),
      );
      return;
    }
    proposal.operations.forEach((operation) => addRow(rowFor(proposal, operation)));
  });
  const visibleChapters = expanded ? outlineChapters : outlineChapters.slice(0, VISIBLE_ROWS);
  const hiddenChapterCount = Math.max(outlineChapters.length - VISIBLE_ROWS, 0);
  const hiddenLessonCount = outlineChapters
    .slice(0, VISIBLE_ROWS)
    .reduce(
      (count, { chapter }) => count + Math.max(chapter.lessons.length - VISIBLE_OUTLINE_LESSONS, 0),
      0,
    );
  const showDetails = state !== CHANGE_SET_STATE.REVISING && state !== CHANGE_SET_STATE.GENERATING;

  // A reload restores the failed receipt, but not the author's in-memory Apply request.
  // Reopen review so media choices and assessment acknowledgements are checked again.
  const recoverThroughReview =
    state === CHANGE_SET_STATE.FAILED &&
    !onRetryApply &&
    liveProposals.some(
      (proposal) =>
        statusOf(proposal) === PROPOSAL_APPLICATION_STATUS.FAILED &&
        proposal.operations.length > 0 &&
        (proposal.decision === PROPOSAL_DECISION.ACCEPTED ||
          proposal.decision === PROPOSAL_DECISION.PENDING),
    );
  const canReview =
    Boolean(onReview) &&
    !generationPending &&
    ([
      CHANGE_SET_STATE.READY,
      CHANGE_SET_STATE.OUTLINE_READY,
      CHANGE_SET_STATE.APPROVED_NOT_APPLIED,
    ].some((value) => value === state) ||
      recoverThroughReview ||
      (state === CHANGE_SET_STATE.FAILED && Boolean(mediaBlockerKey)));
  const canDiscard =
    canReview && !recoverThroughReview && state !== CHANGE_SET_STATE.APPROVED_NOT_APPLIED;
  const canRetry =
    Boolean(onRetryApply) &&
    (state === CHANGE_SET_STATE.FAILED || state === CHANGE_SET_STATE.CONFLICT);
  const isOutlineState = proposals.length > 0 && proposals.every(isOutline);
  const heading = t(
    isOutlineState
      ? "courseAuthoring.changeSet.outlineHeading"
      : "courseAuthoring.changeSet.heading",
  );
  const Icon = STATE_ICON[state];
  const needsAction = canReview || canRetry;
  const spinning = state === CHANGE_SET_STATE.APPLYING || state === CHANGE_SET_STATE.GENERATING;
  const rowLimit = needsAction ? VISIBLE_CARD_ROWS : VISIBLE_ROWS;
  const visibleRows = expanded ? rows : rows.slice(0, rowLimit);
  const hiddenCount = hiddenChapterCount + hiddenLessonCount + Math.max(rows.length - rowLimit, 0);

  const statusNode = (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-1.5 text-xs font-medium", STATE_TONE[state])}
    >
      <Icon className={cn("size-3.5", spinning && "motion-safe:animate-spin")} aria-hidden="true" />
      {t(`courseAuthoring.changeSet.${state}.status`)}
    </span>
  );

  return (
    <section
      className={cn(
        "w-full min-w-0 space-y-3 rounded-mds-card border border-mds-border bg-mds-bg-surface p-4",
        needsAction && "shadow-sm sm:p-5",
      )}
      data-testid={`course-authoring-proposal-group-${requestId}`}
      data-state={state}
      aria-label={heading}
    >
      <header className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="body-base-md text-mds-text">{heading}</h3>
          {statusNode}
        </div>
        <p className="body-sm text-mds-text-secondary">
          {t(`courseAuthoring.changeSet.${state}.description`)}
          {state === CHANGE_SET_STATE.GENERATING && rows.length > 0 && (
            <span className="ml-1 font-medium">
              {t("courseAuthoring.changeSet.readySoFar", { count: rows.length })}
            </span>
          )}
        </p>
      </header>

      {outlineChapters.length > 0 && showDetails && (
        <ol className="space-y-1" data-testid={`course-authoring-outline-${requestId}`}>
          {visibleChapters.map((row, index) => {
            const { proposalId, chapter, chapterNumber, firstLessonNumber } = row;
            const lessons = expanded
              ? chapter.lessons
              : chapter.lessons.slice(0, VISIBLE_OUTLINE_LESSONS);
            const outlineContent = (
              <>
                <span className="flex size-5 shrink-0 items-center justify-center rounded bg-neutral-100 text-xs font-semibold tabular-nums text-neutral-600">
                  {chapterNumber ?? index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-3">
                    <span className="min-w-0 flex-1 break-words font-medium text-neutral-900">
                      {chapter.title}
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-xs text-neutral-500">
                      {t("courseAuthoring.changeSet.lessonCount", {
                        count: chapter.lessons.length,
                      })}
                    </span>
                  </span>
                  {chapter.lessons.length > 0 && (
                    <ul className="mt-1 space-y-0.5 border-l border-neutral-200 pl-3">
                      {lessons.map((lesson, lessonIndex) => (
                        <li
                          key={lesson.id}
                          className="truncate text-xs leading-5 text-neutral-600"
                          title={lesson.title}
                        >
                          {firstLessonNumber !== undefined
                            ? t("courseAuthoring.review.targetLesson", {
                                chapter: chapterNumber,
                                lesson: firstLessonNumber + lessonIndex,
                                title: lesson.title,
                              })
                            : lesson.title}
                        </li>
                      ))}
                    </ul>
                  )}
                </span>
              </>
            );
            return (
              <li key={chapter.id}>
                {canReview ? (
                  <button
                    type="button"
                    className="flex w-full items-start gap-2.5 rounded-md px-1 py-1 text-left text-sm enabled:hover:bg-neutral-100 disabled:cursor-default"
                    disabled={busy}
                    onClick={() => onReview?.(proposalId)}
                  >
                    {outlineContent}
                  </button>
                ) : (
                  <div className="flex w-full items-start gap-2.5 rounded-md px-1 py-1 text-left text-sm">
                    {outlineContent}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {rows.length > 0 && showDetails && (
        <ol className="divide-y divide-mds-border-quiet border-y border-mds-border-quiet">
          {visibleRows.map((row) => {
            const rowContent = (
              <>
                <span className="min-w-0 flex-1 break-words">
                  <span className="font-medium text-mds-text">{row.label}</span>
                  {row.detail && (
                    <span className="block text-mds-text-secondary">{row.detail}</span>
                  )}
                </span>
                <ReviewKindBadge kind={row.kind} />
                {canReview && <ChevronRight className="size-4 shrink-0 text-mds-text-muted" />}
              </>
            );
            return (
              <li key={row.key}>
                {canReview ? (
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center gap-2 rounded-md px-1 py-2 text-left text-sm enabled:hover:bg-neutral-100 disabled:cursor-default"
                    disabled={busy}
                    onClick={() => onReview?.(row.proposalId)}
                  >
                    {rowContent}
                  </button>
                ) : (
                  <div className="flex min-h-11 w-full items-center gap-2 rounded-md px-1 py-2 text-left text-sm">
                    {rowContent}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {showDetails && hiddenCount > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded
            ? t("courseAuthoring.reviewMode.showLess")
            : t("courseAuthoring.changeSet.more", { count: hiddenCount })}
        </Button>
      )}

      {mediaBlockerKey && canReview && (
        <p className="body-sm text-warning-800">{t(mediaBlockerKey)}</p>
      )}

      {needsAction && (
        <div className="flex flex-wrap items-center gap-2">
          {canReview && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => onReview?.()}
              data-testid={`course-authoring-review-changes-${requestId}`}
            >
              {t(
                state === CHANGE_SET_STATE.FAILED
                  ? "courseAuthoring.changeSet.approvedNotApplied.action"
                  : `courseAuthoring.changeSet.${state}.action`,
              )}
            </Button>
          )}
          {canRetry && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={retryDisabled}
              onClick={onRetryApply}
            >
              {t("courseAuthoring.changeSet.retry")}
            </Button>
          )}
          {canDiscard && onDiscard && (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onDiscard}>
              {t("courseAuthoring.changeSet.discard")}
            </Button>
          )}
        </div>
      )}
    </section>
  );
};
