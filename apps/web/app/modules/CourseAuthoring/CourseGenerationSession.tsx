/**
 * Host-independent session controller for course generation and reviewed application.
 * Receives course/language explicitly so the same durable interaction can run in
 * a drawer, route or later inline host. Unmounting does not send a stop command.
 */
import { Link } from "@remix-run/react";
import { CourseAuthoringOrderError } from "@repo/shared";
import { isAxiosError } from "axios";
import { ArrowLeft, CloudOff, LoaderCircle, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { useApplyCourseAuthoringProposals } from "~/api/mutations/useApplyCourseAuthoringProposals";
import { useUploadCourseAuthoringSource } from "~/api/mutations/useUploadCourseAuthoringSource";
import { useCourseHandoff } from "~/api/queries/liveCreators/useCourseHandoff";
import { useCourseAuthoringApplicationQuery } from "~/api/queries/useCourseAuthoringApplicationQuery";
import { authoringSessionKey } from "~/api/queries/useCourseAuthoringSessionQuery";
import { useCourseAuthoringTurnHistoryQuery } from "~/api/queries/useCourseAuthoringTurnHistoryQuery";
import { queryClient } from "~/api/queryClient";
import { getTranslatedApiErrorMessage } from "~/api/utils/getTranslatedApiErrorMessage";
import { invalidateCourseCurriculumData } from "~/api/utils/invalidateCourseCurriculumData";
import { PageWrapper } from "~/components/PageWrapper";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { useToast } from "~/components/ui/use-toast";
import { cn } from "~/lib/utils";
import { PersonScope } from "~/modules/AiPeople/PersonScope";
import { CreatorHandoffHistory } from "~/modules/LiveCreators/CreatorHandoffHistory";

import { COURSE_AUTHORING_HANDLES } from "../../../e2e/data/curriculum/handles";

import { omittablePodcastAssetIds } from "./authoringAssetOmission";
import {
  assetSelectionKey,
  readOmittedAssets,
  writeOmittedAssets,
} from "./authoringAssetSelection";
import {
  activeAssistantRequestIds,
  activeChatRequestId,
  outlineCompletionSequence,
  projectAuthoringTimeline,
} from "./authoringConversation";
import { mediaApplyBlockers, reviewMediaAssets } from "./authoringMediaReadiness";
import { requestGenerationPending } from "./authoringReviewReadiness";
import { isUnavailableAuthoringSession } from "./authoringSessionRecovery";
import { authoringTaskDisplayLabels } from "./authoringTaskLabels";
import { attachAuthoringWorkProgress } from "./authoringWorkProgress";
import { AuthoringActivityRail } from "./components/AuthoringActivityRail";
import { AuthoringAssistantMessages } from "./components/AuthoringAssistantMessages";
import { AuthoringBriefPanel, freshSessionPolicy } from "./components/AuthoringBriefPanel";
import { AuthoringConnectionNotice } from "./components/AuthoringConnectionNotice";
import { ImageLookupContext } from "./components/AuthoringImageLookup";
import {
  AuthoringImagePreviews,
  completedCoverTaskIds,
  readyPictures,
} from "./components/AuthoringImagePreviews";
import {
  CourseCreationProposal,
  isCourseCreationApplied,
} from "./components/CourseCreationProposal";
import { CourseGenerationInteraction } from "./components/CourseGenerationInteraction";
import { ProposalGroup } from "./components/ProposalGroupCard";
import { ProposalReview } from "./components/ProposalReview";
import {
  AUTHORING_APPLICATION_STATUS,
  AUTHORING_APPLY_STATE,
  AUTHORING_CONNECTION_STATE,
  AUTHORING_TASK_KIND,
  AUTHORING_PART_KIND,
  AUTHORING_PART_STATUS,
  AUTHORING_SESSION_STATUS,
  AUTHORING_TASK_STATUS,
  AUTHORING_TOOL_STATUS,
  AUTHORING_TURN_STATUS,
  AUTHORING_WORK_PROGRESS_STAGE,
} from "./courseAuthoring.constants";
import {
  curriculumPreviewFromProposal,
  curriculumPreviewFromProposals,
  excludeAppliedProposals,
  latestCurriculumPreview,
  proposalDependencyClosure,
  projectWorkspaceRecords,
} from "./courseAuthoring.records";
import { readCourseHandoffAnchor } from "./courseHandoffAnchor";
import { useCourseAuthoringChat } from "./hooks/useCourseAuthoringChat";
import { useCourseAuthoringSession } from "./hooks/useCourseAuthoringSession";
import { useCourseAuthoringSocket } from "./hooks/useCourseAuthoringSocket";
import { targetedMentorOperationIds } from "./mentorReferenceFiles";
import {
  AUTHORING_OPERATION_TYPE,
  PROPOSAL_APPLICATION_STATUS,
  PROPOSAL_DECISION,
} from "./review/curriculumReview.constants";
import { prepareCurriculumPreview } from "./review/prepareCurriculumPreview";
import { toReviewProposals } from "./review/reviewProposals";

import type { AuthoringChatMessage } from "./authoringChatTransport";
import type { AuthoringTimelineItem } from "./authoringConversation";
import type { ProposalApplicationStatus } from "./components/ProposalReview";
import type {
  AuthoringCommand,
  AuthoringEvent,
  AuthoringSession,
  AuthoringTask,
  AssetTaskView,
  CurriculumPreview,
  CurriculumPreviewActions,
  ProposalView,
  QuestionView,
  ProposalRegeneration,
  SourcePolicy,
} from "./courseAuthoring.types";
import type { SupportedLanguages } from "@repo/shared";
import type { HandoffTurn } from "~/modules/LiveCreators/liveCreator.types";

/** Displays a recoverable session error without losing the route context. */
const ErrorState = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex min-h-[55vh] max-w-xl flex-col items-center justify-center text-center">
      <CloudOff className="size-6 text-neutral-500" />
      <h1 className="mt-4 text-xl font-semibold">{t("courseAuthoring.conversation.errorTitle")}</h1>
      <p className="mt-2 text-sm leading-6 text-neutral-600">
        {t("courseAuthoring.conversation.errorBody")}
      </p>
      <Button type="button" className="mt-5 gap-2" onClick={onRetry}>
        <RotateCcw className="size-4" /> {t("courseAuthoring.conversation.retry")}
      </Button>
    </div>
  );
};

/** Mirrors the single-column interaction while its saved session loads. */
const LoadingState = () => (
  <div className="mx-auto w-full max-w-3xl space-y-6 pt-16">
    <Skeleton className="h-8 w-2/3" />
    <Skeleton className="h-5 w-4/5" />
    <Skeleton className="h-40 rounded-xl" />
  </div>
);

type TrackedApplication = {
  exportId: string;
  proposalIds: string[];
  confirmed?: boolean;
};

/** Keeps the current export cursor across a page reload while Core owns the durable job and receipt. */
const applicationStorageKey = (courseId: string, sessionId: string) =>
  `course-authoring-application:${courseId}:${sessionId}`;

/** Ignores malformed browser state; the status endpoint remains the authority. */
const readTrackedApplication = (courseId: string, sessionId: string): TrackedApplication | null => {
  if (typeof window === "undefined") return null;
  try {
    const value: unknown = JSON.parse(
      window.sessionStorage.getItem(applicationStorageKey(courseId, sessionId)) ?? "null",
    );
    if (!value || typeof value !== "object") return null;
    const candidate = value as Record<string, unknown>;
    if (typeof candidate.exportId !== "string" || !Array.isArray(candidate.proposalIds))
      return null;
    if (!candidate.proposalIds.every((id) => typeof id === "string")) return null;
    return {
      exportId: candidate.exportId,
      proposalIds: candidate.proposalIds as string[],
      confirmed: candidate.confirmed === true,
    };
  } catch {
    return null;
  }
};

/** Saves only the non-secret export cursor needed to resume status polling. */
const writeTrackedApplication = (
  courseId: string,
  sessionId: string,
  application: TrackedApplication | null,
) => {
  if (typeof window === "undefined") return;
  const key = applicationStorageKey(courseId, sessionId);
  if (application) window.sessionStorage.setItem(key, JSON.stringify(application));
  else window.sessionStorage.removeItem(key);
};

/** Chooses a localized phase label from the durable task kind and lifecycle state. */
const canonicalToolTaskState = (messages: AuthoringChatMessage[]) => {
  const taskIdsByRequest = new Map<string, Set<string>>();
  const activeRequestIds = new Set<string>();

  messages
    .filter((message) => message.role === "assistant")
    .forEach((message) => {
      const requestId = message.metadata?.requestId;
      if (!requestId) return;
      message.parts.forEach((part) => {
        if (part.type !== "data-authoringPart" || part.data.partKind !== AUTHORING_PART_KIND.TOOL)
          return;
        if (part.data.taskId) {
          const taskIds = taskIdsByRequest.get(requestId) ?? new Set<string>();
          taskIds.add(part.data.taskId);
          taskIdsByRequest.set(requestId, taskIds);
        }
        if (
          part.data.status === AUTHORING_PART_STATUS.STREAMING ||
          part.data.tool?.status === AUTHORING_TOOL_STATUS.STARTED
        ) {
          activeRequestIds.add(requestId);
        }
      });
    });

  return { taskIdsByRequest, activeRequestIds };
};

const isDuplicateResearchTask = (task: AuthoringTask, toolTaskIds: Set<string>) => {
  const phaseOrKind = task.phase ?? task.kind;
  const isResearchTask =
    phaseOrKind === AUTHORING_TASK_KIND.RESEARCH ||
    phaseOrKind === AUTHORING_TASK_KIND.SOURCE ||
    phaseOrKind === AUTHORING_TASK_KIND.SOURCE_REFRESH ||
    phaseOrKind === AUTHORING_TASK_KIND.SOURCE_SELECTION;
  const preservesRecoveryControls = [
    AUTHORING_TASK_STATUS.FAILED,
    AUTHORING_TASK_STATUS.STOPPED,
    AUTHORING_TASK_STATUS.SUPERSEDED,
  ].some((value) => value === task.status);
  return isResearchTask && toolTaskIds.has(task.taskId) && !preservesRecoveryControls;
};

function RestoredHandoffHistory({ threadId, messageId }: { threadId: string; messageId: string }) {
  const { data, isError } = useCourseHandoff(threadId, messageId);
  return isError ? null : <CreatorHandoffHistory history={data?.history} />;
}

/** Composes the authoring panels and routes commands through session hooks. */
const CourseGenerationWorkspace = ({
  initialInstruction,
  sourceFocus,
  handoffHistory,
  courseId: id,
  language,
  sessionId,
  embedded = false,
  isDraft = false,
  onPreviewProposalInCurriculum,
  onCurriculumPreviewChange,
  onSessionUnavailable,
  onPermissionRevoked,
}: {
  initialInstruction?: string;
  handoffHistory?: HandoffTurn[];
  sourceFocus?: boolean;
  courseId: string;
  language: SupportedLanguages;
  sessionId: string;
  embedded?: boolean;
  isDraft?: boolean;
  onPreviewProposalInCurriculum?: (
    preview: CurriculumPreview,
    actions: CurriculumPreviewActions,
  ) => void;
  onCurriculumPreviewChange?: (preview: CurriculumPreview | null) => void;
  onSessionUnavailable?: (sessionId: string) => void;
  onPermissionRevoked?: () => void;
}) => {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [applyState, setApplyState] = useState<
    (typeof AUTHORING_APPLY_STATE)[keyof typeof AUTHORING_APPLY_STATE]
  >(AUTHORING_APPLY_STATE.IDLE);
  const restoredHandoff =
    !isDraft && typeof window !== "undefined"
      ? readCourseHandoffAnchor(new URLSearchParams(window.location.search), sessionId)
      : undefined;
  const [trackedApplication] = useState(() => readTrackedApplication(id, sessionId));
  const [exportId, setExportId] = useState<string | null>(
    trackedApplication?.confirmed ? null : (trackedApplication?.exportId ?? null),
  );
  const [pendingApplyRequest, setPendingApplyRequest] = useState<{
    proposalIds: string[];
    acknowledgeAssessmentChanges: boolean;
    omitOptionalAssetIds: string[];
    commandId: string;
  } | null>(null);
  const omissionKey = assetSelectionKey(id, sessionId);
  const [assetSelection, setAssetSelection] = useState(() => ({
    key: omissionKey,
    ids: readOmittedAssets(omissionKey),
  }));
  const omittedOptionalAssetIds =
    assetSelection.key === omissionKey ? assetSelection.ids : readOmittedAssets(omissionKey);
  const setOmittedOptionalAssetIds = (update: string[] | ((current: string[]) => string[])) => {
    setAssetSelection((current) => {
      const ids = current.key === omissionKey ? current.ids : readOmittedAssets(omissionKey);
      return { key: omissionKey, ids: typeof update === "function" ? update(ids) : update };
    });
  };
  const omittedOptionalAssetIdsRef = useRef<string[]>(omittedOptionalAssetIds);
  useEffect(() => {
    omittedOptionalAssetIdsRef.current = omittedOptionalAssetIds;
    writeOmittedAssets(omissionKey, omittedOptionalAssetIds);
  }, [omissionKey, omittedOptionalAssetIds]);
  const [selectedProposalIds, setSelectedProposalIds] = useState<string[]>([]);
  const [appliedProposalIds, setAppliedProposalIds] = useState<Set<string>>(
    () => new Set(trackedApplication?.confirmed ? trackedApplication.proposalIds : []),
  );
  const lastSubmittedApplyProposalIdsRef = useRef<string[]>(trackedApplication?.proposalIds ?? []);
  const notifiedApplicationRef = useRef<string | null>(null);
  const activeApplicationRef = useRef<string | null>(null);
  const refreshedAppliedExportsRef = useRef(new Set<string>());
  const latestSourcePolicyRef = useRef<SourcePolicy | null>(null);
  const sourcePolicySessionRef = useRef<string | null>(null);
  const previewedImages = useRef(new Map<string, { lessonId: string; resourceId: string }>());
  const galleryReply = useRef<((instruction: string) => boolean) | null>(null);
  const authoringSessionRef = useRef<AuthoringSession | undefined>(undefined);
  const authoringEventListenersRef = useRef(
    new Set<(event: import("./courseAuthoring.types").AuthoringEvent) => void>(),
  );
  const { sessionQuery, contextQuery, commandMutation, refetchSnapshot } =
    useCourseAuthoringSession(id, language, sessionId, !isDraft);
  const refetchAuthoringContext = contextQuery.refetch;
  const refreshAfterConfirmedApply = useCallback(
    async (applicationExportId: string) => {
      if (refreshedAppliedExportsRef.current.has(applicationExportId)) return;
      refreshedAppliedExportsRef.current.add(applicationExportId);
      try {
        await invalidateCourseCurriculumData();
        if (!isDraft) await refetchAuthoringContext({ throwOnError: true });
      } catch (error) {
        refreshedAppliedExportsRef.current.delete(applicationExportId);
        throw error;
      }
    },
    [isDraft, refetchAuthoringContext],
  );
  const session = sessionQuery.data;
  const historyQuery = useCourseAuthoringTurnHistoryQuery(
    id,
    sessionId,
    session?.nextBeforeRequestId,
  );
  const olderPages = historyQuery.data?.pages;
  const visibleRecords = useMemo(() => {
    const records = [
      ...(session?.records ?? []),
      ...(olderPages?.flatMap((page) => page.records) ?? []),
    ];
    return [...new Map(records.map((record) => [record.id, record])).values()];
  }, [session?.records, olderPages]);
  const visibleTurns = useMemo(() => {
    const turns = [...(session?.turns ?? []), ...(olderPages?.flatMap((page) => page.turns) ?? [])];
    return [...new Map(turns.map((turn) => [turn.requestId, turn])).values()].sort(
      (left, right) => left.firstSequence - right.firstSequence,
    );
  }, [session?.turns, olderPages]);
  const context = contextQuery.data;
  const unavailableSessionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!sessionQuery.isError || !isUnavailableAuthoringSession(sessionQuery.error)) return;
    if (unavailableSessionRef.current === sessionId) return;
    unavailableSessionRef.current = sessionId;
    onSessionUnavailable?.(sessionId);
  }, [onSessionUnavailable, sessionId, sessionQuery.error, sessionQuery.isError]);
  const targetLabelById = useMemo(() => {
    if (!context) return {};
    const labels: Record<string, string> = { [context.courseId]: context.title };
    context.chapters.forEach((chapter, chapterIndex) => {
      labels[chapter.id] = t("courseAuthoring.review.targetChapter", {
        number: chapterIndex + 1,
        title: chapter.title,
      });
      chapter.lessons.forEach((lesson, lessonIndex) => {
        const lessonLabel = t("courseAuthoring.review.targetLesson", {
          chapter: chapterIndex + 1,
          lesson: lessonIndex + 1,
          title: lesson.title,
        });
        labels[lesson.id] = lessonLabel;
        lesson.blocks?.forEach((block, blockIndex) => {
          labels[block.id] = t("courseAuthoring.review.targetBlock", {
            lesson: lessonLabel,
            number: blockIndex + 1,
          });
        });
      });
    });
    return labels;
  }, [context, t]);
  const applicationStatusByProposalId = useMemo(() => {
    const status = match(applyState)
      .with(
        PROPOSAL_APPLICATION_STATUS.SYNCHRONIZING,
        () => PROPOSAL_APPLICATION_STATUS.SYNCHRONIZING,
      )
      .with(PROPOSAL_APPLICATION_STATUS.APPLYING, () => PROPOSAL_APPLICATION_STATUS.APPLYING)
      .with(PROPOSAL_APPLICATION_STATUS.APPLIED, () => PROPOSAL_APPLICATION_STATUS.APPLIED)
      .with(PROPOSAL_APPLICATION_STATUS.FAILED, () => PROPOSAL_APPLICATION_STATUS.FAILED)
      .with(PROPOSAL_APPLICATION_STATUS.CONFLICT, () => PROPOSAL_APPLICATION_STATUS.CONFLICT)
      .otherwise(() => null);
    const entries: Array<readonly [string, ProposalApplicationStatus]> = [
      ...appliedProposalIds,
    ].map((proposalId) => [proposalId, PROPOSAL_APPLICATION_STATUS.APPLIED]);
    if (status && status !== PROPOSAL_APPLICATION_STATUS.APPLIED) {
      lastSubmittedApplyProposalIdsRef.current.forEach((proposalId) => {
        if (!appliedProposalIds.has(proposalId)) entries.push([proposalId, status]);
      });
    }
    return Object.fromEntries(entries);
  }, [appliedProposalIds, applyState]);

  useEffect(() => {
    authoringSessionRef.current = session;
  }, [session]);

  const subscribeAuthoringEvents = useCallback((listener: (event: AuthoringEvent) => void) => {
    authoringEventListenersRef.current.add(listener);
    return () => authoringEventListenersRef.current.delete(listener);
  }, []);

  /** Accepts a websocket snapshot through the monotonic query projection. */
  const handleSnapshot = useCallback(
    (snapshot: AuthoringSession) => {
      authoringSessionRef.current = snapshot;
      queryClient.setQueryData<AuthoringSession>(authoringSessionKey(id, sessionId), (current) =>
        !current || snapshot.snapshotSequence >= current.snapshotSequence ? snapshot : current,
      );
    },
    [id, sessionId],
  );
  // The draft ID cannot be used to open the editor. Keep the stream mounted
  // until Core supplies the committed course ID, even while hiding the form.
  const [openingDraft, setOpeningDraft] = useState<AuthoringEvent | null>(null);
  const openingCourse =
    isDraft &&
    openingDraft?.sessionId === sessionId &&
    openingDraft.payload.courseId === id &&
    session?.status === AUTHORING_SESSION_STATUS.ACTIVE;
  useEffect(() => {
    if (!openingCourse) return;
    // Recover a missed terminal event without keeping the author locked out.
    const timeout = window.setTimeout(() => {
      setOpeningDraft(null);
      void refetchSnapshot().catch(() => undefined);
    }, 15000);
    return () => window.clearTimeout(timeout);
  }, [openingCourse, openingDraft, refetchSnapshot]);

  const handleEvent = useCallback(
    (eventSession: AuthoringSession, event: AuthoringEvent) => {
      if (isDraft && event.type === "autonomous.apply_requested") setOpeningDraft(event);
      if (event.type === "autonomous.apply_failed" || event.type === "session.course_attached")
        setOpeningDraft(null);
      authoringSessionRef.current = eventSession;
      queryClient.setQueryData<AuthoringSession>(authoringSessionKey(id, sessionId), (current) =>
        !current || eventSession.snapshotSequence >= current.snapshotSequence
          ? eventSession
          : current,
      );
      authoringEventListenersRef.current.forEach((listener) => listener(event));
      if (
        event.type === "application.changed" &&
        event.payload.status === AUTHORING_APPLICATION_STATUS.APPLIED &&
        typeof event.payload.exportId === "string"
      ) {
        void refreshAfterConfirmedApply(event.payload.exportId).catch(() => undefined);
      }
    },
    [id, isDraft, refreshAfterConfirmedApply, sessionId],
  );
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const connection = useCourseAuthoringSocket({
    courseId: id,
    session,
    onSnapshot: handleSnapshot,
    onEvent: handleEvent,
    onRefresh: refetchSnapshot,
    onSessionUnavailable,
    onPermissionRevoked,
    reconnectAttempt,
    allowCourseAttachment: isDraft,
  });
  let displayedConnection = connection;
  if (sessionQuery.isError) {
    if (isUnavailableAuthoringSession(sessionQuery.error))
      displayedConnection = AUTHORING_CONNECTION_STATE.SESSION_UNAVAILABLE;
    else if (isAxiosError(sessionQuery.error) && sessionQuery.error.response?.status === 403)
      displayedConnection = AUTHORING_CONNECTION_STATE.PERMISSION_REVOKED;
  }
  const accessUnavailable =
    displayedConnection === AUTHORING_CONNECTION_STATE.PERMISSION_REVOKED ||
    displayedConnection === AUTHORING_CONNECTION_STATE.SESSION_UNAVAILABLE;
  const projection = useMemo(
    () => projectWorkspaceRecords(visibleRecords, session?.tasks ?? []),
    [visibleRecords, session?.tasks],
  );
  useEffect(() => {
    const applied = [...projection.applications]
      .reverse()
      .find((application) => application.status === AUTHORING_APPLICATION_STATUS.APPLIED);
    if (applied)
      void refreshAfterConfirmedApply(applied.exportId ?? applied.id).catch(() => undefined);
  }, [projection.applications, refreshAfterConfirmedApply]);
  const lastProjectionRecoveryRef = useRef<string | null>(null);
  useEffect(() => {
    if (projection.unsupportedRecordCount === 0) {
      lastProjectionRecoveryRef.current = null;
      return;
    }
    if (lastProjectionRecoveryRef.current === sessionId) return;
    lastProjectionRecoveryRef.current = sessionId;
    void refetchSnapshot().catch(() => undefined);
  }, [projection.unsupportedRecordCount, refetchSnapshot, sessionId]);
  useEffect(() => {
    const application = readTrackedApplication(id, sessionId);
    if (!application?.confirmed) return;
    if (
      application.proposalIds.every((proposalId) =>
        projection.proposals.some(
          (proposal) =>
            proposal.id === proposalId && proposal.decision === PROPOSAL_DECISION.APPLIED,
        ),
      )
    ) {
      writeTrackedApplication(id, sessionId, null);
    }
  }, [id, projection.proposals, sessionId]);
  useEffect(() => {
    if (!trackedApplication?.confirmed) return;
    void refreshAfterConfirmedApply(trackedApplication.exportId);
  }, [refreshAfterConfirmedApply, trackedApplication]);
  const attemptedTargetIds = useMemo(
    () =>
      new Set(
        context?.chapters.flatMap((chapter) => [
          ...(chapter.lessons.some((lesson) => (lesson.assessmentAttemptCount ?? 0) > 0)
            ? [chapter.id]
            : []),
          ...chapter.lessons
            .filter((lesson) => (lesson.assessmentAttemptCount ?? 0) > 0)
            .map((lesson) => lesson.id),
        ]) ?? [],
      ),
    [context?.chapters],
  );
  const curriculumPreview = useMemo(() => {
    if (session?.status === AUTHORING_SESSION_STATUS.DISCARDED) return null;

    const preview = latestCurriculumPreview(
      projection.proposals,
      projection.previews,
      appliedProposalIds,
    );
    return preview
      ? {
          ...preview,
          sources: projection.sources,
          targetedMentorOperationIds: targetedMentorOperationIds(session?.records ?? []),
          authoringSessionId: session?.sessionId,
          readyAssetIds: projection.readyAssetIds,
          mediaAssets: reviewMediaAssets(projection.proposals),
          mediaTasks: projection.assetTasks,
          omittedMediaAssetIds: omittedOptionalAssetIds,
        }
      : null;
  }, [
    appliedProposalIds,
    projection.previews,
    projection.proposals,
    projection.sources,
    projection.readyAssetIds,
    projection.assetTasks,
    omittedOptionalAssetIds,
    session?.sessionId,
    session?.records,
    session?.status,
  ]);

  useEffect(() => {
    onCurriculumPreviewChange?.(curriculumPreview);
  }, [curriculumPreview, onCurriculumPreviewChange]);
  const mutateAuthoringCommand = commandMutation.mutateAsync;
  const sendChatCommand = useCallback(
    (
      commandInput: Omit<AuthoringCommand, "schemaVersion" | "commandId"> & {
        commandId: string;
      },
    ) => mutateAuthoringCommand(commandInput),
    [mutateAuthoringCommand],
  );
  const getAuthoringSession = useCallback(() => authoringSessionRef.current, []);
  const authoringChat = useCourseAuthoringChat({
    chatId: session?.sessionId ?? `course-authoring-${id}`,
    conversation: projection.conversation,
    turns: visibleTurns,
    sendCommand: sendChatCommand,
    subscribe: subscribeAuthoringEvents,
    getSession: getAuthoringSession,
  });
  const busy = commandMutation.isPending;
  /** Finalizes a durable receipt exactly once, without letting a refresh failure block later work. */
  const completeAppliedApplication = useCallback(
    async (applicationExportId: string) => {
      const notificationKey = `${applicationExportId}:applied`;
      if (notifiedApplicationRef.current === notificationKey) return;
      notifiedApplicationRef.current = notificationKey;
      setPendingApplyRequest(null);
      setAppliedProposalIds((current) => {
        const next = new Set(current);
        lastSubmittedApplyProposalIdsRef.current.forEach((proposalId) => next.add(proposalId));
        return next;
      });
      writeTrackedApplication(id, sessionId, {
        exportId: applicationExportId,
        proposalIds: lastSubmittedApplyProposalIdsRef.current,
        confirmed: true,
      });
      try {
        await refreshAfterConfirmedApply(applicationExportId);
        onCurriculumPreviewChange?.(null);
        toast({ description: t("courseAuthoring.conversation.applied") });
      } catch {
        toast({
          description: t("courseAuthoring.errors.appliedRefreshPending"),
        });
      } finally {
        lastSubmittedApplyProposalIdsRef.current = [];
        setExportId(null);
        setApplyState(AUTHORING_APPLY_STATE.IDLE);
      }
    },
    [id, onCurriculumPreviewChange, refreshAfterConfirmedApply, sessionId, t, toast],
  );
  const applyMutation = useApplyCourseAuthoringProposals({
    courseId: id,
    sessionId: session?.sessionId,
    onPreparing: () => setApplyState(AUTHORING_APPLY_STATE.PREPARING),
    onSuccess: async (result) => {
      activeApplicationRef.current = result.exportId;
      writeTrackedApplication(id, sessionId, {
        exportId: result.exportId,
        proposalIds: lastSubmittedApplyProposalIdsRef.current,
      });
      setExportId(result.exportId);
      if (result.status === AUTHORING_APPLICATION_STATUS.APPLIED) {
        await completeAppliedApplication(result.exportId);
        return;
      }
      setApplyState(
        result.status === "queued" || result.status === "running"
          ? AUTHORING_APPLY_STATE.APPLYING
          : result.status,
      );
    },
    onError: (error) => {
      const message = isAxiosError(error) ? error.response?.data?.message : null;
      const errorKey = Array.isArray(message) ? message[0] : message;
      if (errorKey === "courseAuthoring.errors.receiptSynchronizationPending") {
        setApplyState(AUTHORING_APPLY_STATE.SYNCHRONIZING);
        toast({ description: t("courseAuthoring.errors.receiptSynchronizationPending") });
        return;
      }
      if (errorKey === "courseAuthoring.errors.mediaInProgress") {
        setApplyState(AUTHORING_APPLY_STATE.IDLE);
        toast({ description: t(errorKey) });
        return;
      }
      setApplyState(AUTHORING_APPLY_STATE.FAILED);
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t("courseAuthoring.errors.applicationFailed"),
        ),
      });
    },
  });
  const reviewBusy =
    busy ||
    applyMutation.isPending ||
    applyState === AUTHORING_APPLY_STATE.PREPARING ||
    applyState === AUTHORING_APPLY_STATE.SYNCHRONIZING ||
    applyState === AUTHORING_APPLY_STATE.APPLYING;
  const applicationQuery = useCourseAuthoringApplicationQuery(id, session?.sessionId, exportId);
  useEffect(() => {
    const result = applicationQuery.data;
    if (!result) return;
    if (result.status === "queued" || result.status === "running") {
      activeApplicationRef.current = result.exportId;
      setApplyState(AUTHORING_APPLY_STATE.APPLYING);
      return;
    }
    if (result.status === AUTHORING_APPLICATION_STATUS.APPLIED) {
      void completeAppliedApplication(result.exportId);
      return;
    }
    setApplyState(result.status);
    const notificationKey = `${result.exportId}:${result.status}`;
    if (notifiedApplicationRef.current === notificationKey) return;
    notifiedApplicationRef.current = notificationKey;
    if (
      result.status === AUTHORING_APPLICATION_STATUS.CONFLICT ||
      result.status === AUTHORING_APPLICATION_STATUS.FAILED
    ) {
      // Restore historical status without announcing an old failure as a new error.
      if (activeApplicationRef.current !== result.exportId) return;
      activeApplicationRef.current = null;
      toast({
        variant: "destructive",
        description:
          result.reason?.startsWith("courseAuthoring.errors.") ||
          result.reason === "adminCourseView.toast.languageNotSupported"
            ? t(result.reason, { defaultValue: t("courseAuthoring.errors.applicationFailed") })
            : t("courseAuthoring.errors.applicationFailed"),
      });
      return;
    }
    setExportId(null);
    writeTrackedApplication(id, sessionId, null);
    setApplyState(AUTHORING_APPLY_STATE.IDLE);
  }, [applicationQuery.data, completeAppliedApplication, id, sessionId, t, toast]);

  /** Sends a workspace command and reports a localized success message. */
  const command = (body: Parameters<typeof commandMutation.mutate>[0], success?: string) => {
    commandMutation.mutate(body, {
      onSuccess: () => success && toast({ description: success }),
      onError: (error) => {
        toast({
          variant: "destructive",
          description: getTranslatedApiErrorMessage(
            error,
            t,
            t("courseAuthoring.errors.invalidCommand"),
          ),
        });
      },
    });
  };
  /** Keeps targeted feedback until the durable regeneration command is accepted. */
  const regenerateProposal = async (proposal: ProposalView, feedback?: string) => {
    const body = {
      action: "proposal.regenerate" as const,
      targetId: proposal.id,
      expectedRevision: proposal.revision,
      ...(feedback?.trim() ? { feedback: feedback.trim() } : {}),
    };
    if (!feedback?.trim()) {
      command(body);
      return;
    }
    try {
      await commandMutation.mutateAsync(body);
    } catch (error) {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t("courseAuthoring.errors.invalidCommand"),
        ),
      });
      throw error;
    }
  };
  const regenerateProposalBatch = useCallback(
    async (regenerations: ProposalRegeneration[]) => {
      if (regenerations.length === 0) return;
      try {
        await commandMutation.mutateAsync({
          action: "proposal.regenerate.batch",
          commandId: crypto.randomUUID(),
          regenerations,
        });
      } catch (error) {
        toast({
          variant: "destructive",
          description: getTranslatedApiErrorMessage(
            error,
            t,
            t("courseAuthoring.errors.invalidCommand"),
          ),
        });
        throw error;
      }
    },
    [commandMutation, t, toast],
  );
  const sendProposalFeedbackBatch = useCallback(
    async (
      proposalViews: ProposalView[],
      feedbacks: Array<{ proposalId: string; feedback: string }>,
    ) => {
      const proposalsById = new Map(proposalViews.map((proposal) => [proposal.id, proposal]));
      const regenerations = feedbacks.flatMap(({ proposalId, feedback }) => {
        const proposal = proposalsById.get(proposalId);
        return proposal
          ? [
              {
                targetId: proposal.id,
                expectedRevision: proposal.revision,
                feedback: feedback.trim(),
              },
            ]
          : [];
      });
      if (regenerations.length !== feedbacks.length) {
        toast({
          variant: "destructive",
          description: t("courseAuthoring.errors.invalidCommand"),
        });
        throw new Error("AUTHORING_PROPOSAL_NOT_FOUND");
      }
      await regenerateProposalBatch(regenerations);
    },
    [regenerateProposalBatch, t, toast],
  );
  /** Records an explicit proposal decision. Educational warnings remain informational. */
  const decideProposal = useCallback(
    async (proposal: ProposalView, accepted: boolean) => {
      try {
        await commandMutation.mutateAsync({
          action: accepted ? "proposal.accept" : "proposal.reject",
          targetId: proposal.id,
          expectedRevision: proposal.revision,
        });
      } catch (error) {
        toast({
          variant: "destructive",
          description: getTranslatedApiErrorMessage(
            error,
            t,
            t("courseAuthoring.errors.invalidCommand"),
          ),
        });
        throw error;
      }
    },
    [commandMutation, t, toast],
  );

  /** Resume the waiting task, then keep the grant for future requests. */
  const answerQuestion = async (
    question: QuestionView,
    answer: string,
    sourcePolicy?: SourcePolicy,
  ) => {
    try {
      await commandMutation.mutateAsync({
        action: "question.answer",
        targetId: question.taskId,
        expectedRevision: question.revision,
        ...(sourcePolicy && { sourcePolicy }),
        answer,
      });
    } catch (error) {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t("courseAuthoring.errors.invalidCommand"),
        ),
      });
      throw error;
    }
    if (question.capability !== null && answer === "allow") {
      const currentPolicy =
        latestSourcePolicyRef.current ?? projection.sourcePolicy ?? freshSessionPolicy;
      const nextPolicy: SourcePolicy = {
        ...currentPolicy,
        webEnabled: true,
        ...(question.capability === "deep_research" ? { researchDepth: "deep" as const } : {}),
      };
      try {
        await commandMutation.mutateAsync({ action: "sources.select", sourcePolicy: nextPolicy });
        latestSourcePolicyRef.current = nextPolicy;
      } catch {
        toast({
          description: t(
            question.capability === "deep_research"
              ? "courseAuthoring.errors.deepResearchPreferenceNotSaved"
              : "courseAuthoring.errors.webSearchPreferenceNotSaved",
          ),
        });
      }
    }
  };
  /** Dispatches the dedicated asset approval or retry command. */
  const actOnAsset = (asset: AssetTaskView, action: "asset.retry_submission") => {
    if (asset.revision === null) return;
    command({ action, targetId: asset.taskId, expectedRevision: asset.revision });
  };
  /** Persists the explicit source policy selected for future requests. */
  const selectSources = useCallback(
    (sourcePolicy: SourcePolicy) => {
      if (!session || session.status !== AUTHORING_SESSION_STATUS.ACTIVE) return;
      latestSourcePolicyRef.current = sourcePolicy;
      commandMutation.mutate({ action: "sources.select", sourcePolicy });
    },
    [commandMutation, session],
  );
  /** Reapplies an explicit source replacement and the author's selected lesson tasks. */
  const refreshSource = useCallback(
    (
      oldSourceVersionId: string,
      replacementSourceVersionId: string,
      sourcePolicy?: SourcePolicy,
      selectedTaskIds?: string[],
    ) => {
      if (!session || session.status !== AUTHORING_SESSION_STATUS.ACTIVE) return;
      commandMutation.mutate({
        action: "source.refresh",
        targetId: oldSourceVersionId,
        replacementSourceVersionId,
        ...(sourcePolicy ? { sourcePolicy } : {}),
        ...(selectedTaskIds?.length ? { selectedTaskIds } : {}),
      });
    },
    [commandMutation, session],
  );
  useEffect(() => {
    if (!session || sourcePolicySessionRef.current === session.sessionId) return;
    sourcePolicySessionRef.current = session.sessionId;
    latestSourcePolicyRef.current = projection.sourcePolicy;
  }, [projection.sourcePolicy, session]);
  const uploadMutation = useUploadCourseAuthoringSource({
    courseId: id,
    language,
    sessionId: session?.sessionId,
  });

  /** Report the first selected media blocker before starting Apply. */
  const assertMediaReady = useCallback(
    (proposals: ProposalView[], current: typeof projection, omittedAssetIds: string[]) => {
      const [blocker] = mediaApplyBlockers(
        reviewMediaAssets(proposals),
        current.assetTasks,
        current.readyAssetIds,
        omittedAssetIds,
      );
      if (!blocker) return;
      const message = t(blocker.messageKey);
      toast({
        ...(blocker.messageKey !== "courseAuthoring.errors.mediaInProgress" && {
          variant: "destructive",
        }),
        description: message,
      });
      throw new Error(message);
    },
    [t, toast],
  );
  /** Starts application for accepted proposals after all safeguards pass. */
  const applySelected = useCallback(
    async (
      proposalIds: string[],
      acknowledgeAssessmentChanges: boolean,
      omitOptionalAssetIds: string[],
      commandId: string = crypto.randomUUID(),
    ) => {
      lastSubmittedApplyProposalIdsRef.current = proposalIds;
      const latestSession = authoringSessionRef.current;
      const latestProjection = latestSession
        ? projectWorkspaceRecords(latestSession.records, latestSession.tasks)
        : projection;
      const selectedProposals = latestProjection.proposals.filter((proposal) =>
        proposalIds.includes(proposal.id),
      );
      const omittablePodcasts = omittablePodcastAssetIds(latestProjection.assetTasks);
      assertMediaReady(selectedProposals, latestProjection, [
        ...omitOptionalAssetIds,
        ...omittedOptionalAssetIdsRef.current,
      ]);
      const optionalAssetIds = new Set(
        selectedProposals
          .flatMap((proposal) => proposal.assetRequests ?? [])
          .filter((asset) =>
            asset.purpose === "podcast"
              ? omittablePodcasts.includes(asset.assetId)
              : !asset.required,
          )
          .map((asset) => asset.assetId),
      );
      const request = {
        proposalIds,
        acknowledgeAssessmentChanges,
        omitOptionalAssetIds: [
          ...new Set([...omitOptionalAssetIds, ...omittedOptionalAssetIdsRef.current]),
        ].filter((assetId) => optionalAssetIds.has(assetId)),
        commandId,
      };
      setPendingApplyRequest(request);
      await applyMutation.mutateAsync(request);
    },
    [applyMutation, assertMediaReady, projection],
  );
  /** Commits one request-level decision set, then submits exactly one atomic native apply selection. */
  const reviewGroupAndApply = useCallback(
    async (
      requestId: string,
      proposals: ProposalView[],
      selectedProposalIds: string[],
      {
        acknowledgeAssessmentChanges = false,
        rejectedProposalIds = [],
      }: {
        acknowledgeAssessmentChanges?: boolean;
        rejectedProposalIds?: string[];
      } = {},
    ) => {
      const latestSession = authoringSessionRef.current;
      const latestProjection = latestSession
        ? projectWorkspaceRecords(latestSession.records, latestSession.tasks)
        : projection;
      const latestProposals = latestSession ? latestProjection.proposals : proposals;
      const latestById = new Map(latestProposals.map((proposal) => [proposal.id, proposal]));
      if (
        proposals.some((proposal) => {
          const latest = latestById.get(proposal.id);
          return latest && latest.revision !== proposal.revision;
        })
      ) {
        const message = t("courseAuthoring.errors.previewUnavailable");
        toast({ variant: "destructive", description: message });
        throw new Error(message);
      }
      // Review callbacks outlive the snapshot that opened the drawer. A prior
      // accept can succeed even if application fails; retries must use its
      // current decision and revision rather than accepting that draft again.
      const currentProposals = proposals.map((proposal) => latestById.get(proposal.id) ?? proposal);
      const availableProposals = [
        ...new Map(
          [...projection.proposals, ...latestProposals].map((item) => [item.id, item]),
        ).values(),
      ];
      // Withdraw an entire draft request, including an already approved outline.
      // proposal.review only accepts pending proposals; request.discard preserves applied history.
      const discardable = currentProposals.filter(
        (proposal) =>
          (proposal.decision === PROPOSAL_DECISION.PENDING ||
            proposal.decision === PROPOSAL_DECISION.ACCEPTED) &&
          !appliedProposalIds.has(proposal.id),
      );
      if (
        selectedProposalIds.length === 0 &&
        discardable.length > 0 &&
        discardable.every((proposal) => rejectedProposalIds.includes(proposal.id))
      ) {
        try {
          await commandMutation.mutateAsync({
            action: "request.discard",
            commandId: crypto.randomUUID(),
            targetId: requestId,
          });
        } catch (error) {
          toast({
            variant: "destructive",
            description: getTranslatedApiErrorMessage(
              error,
              t,
              t("courseAuthoring.errors.invalidCommand"),
            ),
          });
          throw error;
        }
        return;
      }
      const selected = currentProposals.filter(
        (proposal) =>
          selectedProposalIds.includes(proposal.id) &&
          proposal.decision !== PROPOSAL_DECISION.APPLIED &&
          !appliedProposalIds.has(proposal.id),
      );
      const closure = proposalDependencyClosure(
        selected.map((proposal) => proposal.id),
        availableProposals,
      );
      if (closure.missingDependencies.length > 0) {
        toast({
          variant: "destructive",
          description: t("courseAuthoring.errors.missingDependency"),
        });
        throw new Error("AUTHORING_MISSING_PROPOSAL_DEPENDENCY");
      }
      const selectedIds = new Set(
        closure.ids.filter((proposalId) => {
          const proposal =
            latestById.get(proposalId) ??
            projection.proposals.find((item) => item.id === proposalId);
          return (
            proposal?.decision !== PROPOSAL_DECISION.APPLIED && !appliedProposalIds.has(proposalId)
          );
        }),
      );
      assertMediaReady(
        availableProposals.filter((proposal) => selectedIds.has(proposal.id)),
        latestProjection,
        omittedOptionalAssetIdsRef.current,
      );
      if (
        selectedProposalIds.length > 0 &&
        requestGenerationPending(
          latestSession?.tasks ?? [],
          requestId,
          latestProposals,
          latestProjection.assetTasks,
          omittedOptionalAssetIdsRef.current,
        )
      ) {
        const message = t("courseAuthoring.errors.proposalNotReady");
        toast({ description: message });
        throw new Error(message);
      }
      const reviews = currentProposals
        .filter(
          (proposal) =>
            proposal.decision === PROPOSAL_DECISION.PENDING && selectedIds.has(proposal.id),
        )
        .map((proposal) => ({
          proposalId: proposal.id,
          expectedRevision: proposal.revision,
          accepted: true,
        }));
      // Rejections staged in the same review travel in the same session-locked command.
      currentProposals
        .filter(
          (proposal) =>
            proposal.decision === PROPOSAL_DECISION.PENDING &&
            rejectedProposalIds.includes(proposal.id) &&
            !selectedIds.has(proposal.id),
        )
        .forEach((proposal) =>
          reviews.push({
            proposalId: proposal.id,
            expectedRevision: proposal.revision,
            accepted: false,
          }),
        );
      if (reviews.length > 0) {
        try {
          await commandMutation.mutateAsync({
            action: "proposal.review",
            commandId: crypto.randomUUID(),
            requestId,
            reviews,
          });
        } catch (error) {
          toast({
            variant: "destructive",
            description: getTranslatedApiErrorMessage(
              error,
              t,
              t("courseAuthoring.errors.invalidCommand"),
            ),
          });
          throw error;
        }
      }
      const applicableIds = [...selectedIds].filter((proposalId) =>
        availableProposals.some(
          (proposal) => proposal.id === proposalId && proposal.operations.length > 0,
        ),
      );
      if (applicableIds.length > 0)
        await applySelected(applicableIds, acknowledgeAssessmentChanges, []);
    },
    [appliedProposalIds, applySelected, assertMediaReady, commandMutation, projection, t, toast],
  );
  /** Reviews a single result and starts its native apply, including required same-request changes. */
  const applyProposal = useCallback(
    async (proposal: ProposalView) => {
      const requestId = session?.tasks.find((task) => task.taskId === proposal.taskId)?.requestId;
      if (requestId) {
        const proposals = projection.proposals.filter((item) =>
          session?.tasks.some(
            (task) => task.taskId === item.taskId && task.requestId === requestId,
          ),
        );
        await reviewGroupAndApply(requestId, proposals, [proposal.id]);
        return;
      }
      if (proposal.decision === PROPOSAL_DECISION.PENDING) {
        await decideProposal(proposal, true);
      }
      if (proposal.operations.length === 0) return;
      await applySelected([proposal.id], false, []);
    },
    [applySelected, decideProposal, projection.proposals, reviewGroupAndApply, session?.tasks],
  );
  /** Refresh missing dependencies once and preserve precise preview diagnostics. */
  const preparePreview = useCallback(
    async (
      build: (snapshot?: AuthoringSession, inspectIncomplete?: boolean) => CurriculumPreview | null,
    ) => {
      try {
        return await prepareCurriculumPreview(build, async () => {
          const refreshed = await refetchSnapshot();
          const current = authoringSessionRef.current;
          return current && refreshed && current.snapshotSequence > refreshed.snapshotSequence
            ? current
            : refreshed;
        });
      } catch (error) {
        console.error("Course authoring preview failed", {
          sessionId,
          code: error instanceof CourseAuthoringOrderError ? error.code : "previewBuildFailed",
          operationIds: projection.proposals.flatMap((proposal) =>
            proposal.operations.map((operation) => operation.operationId),
          ),
          error,
        });
        toast({
          variant: "destructive",
          description: t(
            error instanceof CourseAuthoringOrderError
              ? `courseAuthoring.errors.${error.code}`
              : "courseAuthoring.errors.previewBuildFailed",
          ),
        });
        return null;
      }
    },
    [projection.proposals, refetchSnapshot, sessionId, t, toast],
  );
  const retryPodcast = useCallback(
    async (assetId: string) => {
      const latest = authoringSessionRef.current;
      if (!latest || latest.status !== AUTHORING_SESSION_STATUS.ACTIVE) return;
      const current = projectWorkspaceRecords(latest.records, latest.tasks).assetTasks.find(
        (asset) =>
          asset.request.assetId === assetId && asset.request.purpose === "podcast" && !asset.ready,
      );
      if (
        !current ||
        (current.status !== AUTHORING_TASK_STATUS.WAITING_AUTHOR &&
          current.status !== AUTHORING_TASK_STATUS.FAILED)
      )
        return;
      try {
        if (current.action && current.revision !== null) {
          await commandMutation.mutateAsync({
            action: current.action,
            targetId: current.taskId,
            expectedRevision: current.revision,
          });
        } else if (current.status === AUTHORING_TASK_STATUS.FAILED) {
          await commandMutation.mutateAsync({ action: "task.retry", targetId: current.taskId });
        }
      } catch (error) {
        toast({
          variant: "destructive",
          description: getTranslatedApiErrorMessage(
            error,
            t,
            t("courseAuthoring.errors.invalidCommand"),
          ),
        });
        throw error;
      }
    },
    [commandMutation, t, toast],
  );
  /** Opens a request's proposals in curriculum review mode, bound to one batch apply. */
  const previewProposalGroupInCurriculum = useCallback(
    async (requestId: string, proposals: ProposalView[], focusProposalId?: string) => {
      if (
        requestGenerationPending(
          session?.tasks ?? [],
          requestId,
          projection.proposals,
          projection.assetTasks,
          omittedOptionalAssetIdsRef.current,
          true,
        )
      )
        return;
      const appliedIds = new Set([
        ...appliedProposalIds,
        ...Object.entries(applicationStatusByProposalId)
          .filter(([, status]) => status === PROPOSAL_APPLICATION_STATUS.APPLIED)
          .map(([proposalId]) => proposalId),
      ]);
      let currentProposals = excludeAppliedProposals(proposals, appliedIds);
      const preview = await preparePreview((snapshot, inspectIncomplete) => {
        if (snapshot) {
          const refreshed = projectWorkspaceRecords(snapshot.records, snapshot.tasks);
          const refreshedProposals = excludeAppliedProposals(
            refreshed.proposals.filter((item) =>
              snapshot.tasks.some(
                (task) => task.taskId === item.taskId && task.requestId === requestId,
              ),
            ),
            appliedIds,
          );
          // Older requests can live outside the current snapshot's history window.
          if (refreshedProposals.length > 0) currentProposals = refreshedProposals;
        }
        return curriculumPreviewFromProposals(
          currentProposals,
          context,
          `request-${requestId}`,
          snapshot?.applicationDelta ?? session?.applicationDelta,
          inspectIncomplete,
        );
      });
      if (!preview || !onPreviewProposalInCurriculum) return;
      const reviewable = currentProposals.filter(
        (proposal) =>
          proposal.decision === PROPOSAL_DECISION.PENDING ||
          proposal.decision === PROPOSAL_DECISION.ACCEPTED,
      );
      onPreviewProposalInCurriculum(
        {
          ...preview,
          sources: projection.sources,
          targetedMentorOperationIds: targetedMentorOperationIds(session?.records ?? []),
          authoringSessionId: session?.sessionId,
          readyAssetIds: projection.readyAssetIds,
          proposals: toReviewProposals(reviewable),
          mediaAssets: reviewMediaAssets(reviewable),
          mediaTasks: projection.assetTasks,
          omittedMediaAssetIds: omittedOptionalAssetIdsRef.current,
          focusProposalId,
          courseTitle: context?.title,
          assessedLessonIds: [...attemptedTargetIds],
        },
        {
          applyReview: ({
            acceptedProposalIds,
            rejectedProposalIds,
            acknowledgeAssessmentChanges,
          }) =>
            reviewGroupAndApply(requestId, currentProposals, acceptedProposalIds, {
              acknowledgeAssessmentChanges,
              rejectedProposalIds,
            }),
          retryPodcast,
          refineBatch: (feedbacks) => sendProposalFeedbackBatch(currentProposals, feedbacks),
        },
      );
    },
    [
      applicationStatusByProposalId,
      appliedProposalIds,
      preparePreview,
      session?.applicationDelta,
      attemptedTargetIds,
      context,
      onPreviewProposalInCurriculum,
      projection.sources,
      projection.assetTasks,
      projection.proposals,
      session?.tasks,
      session?.records,
      projection.readyAssetIds,
      session?.sessionId,
      reviewGroupAndApply,
      retryPodcast,
      sendProposalFeedbackBatch,
    ],
  );
  /** Opens one result in review mode; grouped results open with their whole request. */
  const previewProposalInCurriculum = useCallback(
    async (proposal: ProposalView) => {
      const requestId = session?.tasks.find((task) => task.taskId === proposal.taskId)?.requestId;
      if (requestId) {
        const proposals = projection.proposals.filter((item) =>
          session?.tasks.some(
            (task) => task.taskId === item.taskId && task.requestId === requestId,
          ),
        );
        await previewProposalGroupInCurriculum(requestId, proposals, proposal.id);
        return;
      }
      const preview = await preparePreview((snapshot, inspectIncomplete) => {
        const latest = snapshot
          ? (projectWorkspaceRecords(snapshot.records, snapshot.tasks).proposals.find(
              (item) => item.id === proposal.id,
            ) ?? proposal)
          : proposal;
        return latest
          ? curriculumPreviewFromProposal(
              latest,
              context,
              snapshot?.applicationDelta ?? session?.applicationDelta,
              inspectIncomplete,
            )
          : null;
      });
      if (!preview || !onPreviewProposalInCurriculum) return;
      onPreviewProposalInCurriculum(
        {
          ...preview,
          sources: projection.sources,
          targetedMentorOperationIds: targetedMentorOperationIds(session?.records ?? []),
          authoringSessionId: session?.sessionId,
          readyAssetIds: projection.readyAssetIds,
          proposals: toReviewProposals([proposal]),
          mediaAssets: reviewMediaAssets([proposal]),
          mediaTasks: projection.assetTasks,
          omittedMediaAssetIds: omittedOptionalAssetIdsRef.current,
          focusProposalId: proposal.id,
          courseTitle: context?.title,
          assessedLessonIds: [...attemptedTargetIds],
        },
        {
          applyReview: async ({ acceptedProposalIds }) => {
            if (acceptedProposalIds.includes(proposal.id)) {
              await applyProposal(proposal);
              return;
            }
            await decideProposal(proposal, false);
          },
          retryPodcast,
          refineBatch: (feedbacks) => sendProposalFeedbackBatch([proposal], feedbacks),
        },
      );
    },
    [
      applyProposal,
      attemptedTargetIds,
      context,
      decideProposal,
      onPreviewProposalInCurriculum,
      previewProposalGroupInCurriculum,
      preparePreview,
      session?.applicationDelta,
      projection.proposals,
      projection.assetTasks,
      projection.sources,
      retryPodcast,
      session?.records,
      projection.readyAssetIds,
      session?.sessionId,
      sendProposalFeedbackBatch,
      session?.tasks,
    ],
  );
  /** Recheck the selected media before retrying the same Apply request. */
  const retryPendingApply = async () => {
    if (!pendingApplyRequest) return;
    try {
      const refreshed = await refetchSnapshot();
      if (applyState === AUTHORING_APPLY_STATE.SYNCHRONIZING) {
        applyMutation.mutate(pendingApplyRequest);
        return;
      }
      const latest = authoringSessionRef.current;
      const snapshot =
        refreshed && (!latest || refreshed.snapshotSequence >= latest.snapshotSequence)
          ? refreshed
          : latest;
      const current = snapshot
        ? projectWorkspaceRecords(snapshot.records, snapshot.tasks)
        : projection;
      const proposals = current.proposals.filter((proposal) =>
        pendingApplyRequest.proposalIds.includes(proposal.id),
      );
      const [blocker] = mediaApplyBlockers(
        reviewMediaAssets(proposals),
        current.assetTasks,
        current.readyAssetIds,
        pendingApplyRequest.omitOptionalAssetIds,
      );
      if (blocker) {
        toast({ description: t(blocker.messageKey) });
        return;
      }
      applyMutation.mutate(pendingApplyRequest);
    } catch (error) {
      toast({
        variant: "destructive",
        description: getTranslatedApiErrorMessage(
          error,
          t,
          t("courseAuthoring.errors.invalidCommand"),
        ),
      });
    }
  };

  if (!accessUnavailable && (sessionQuery.isError || (!isDraft && contextQuery.isError))) {
    return (
      <PageWrapper>
        <ErrorState
          onRetry={() => {
            void sessionQuery.refetch();
            if (!isDraft) void contextQuery.refetch();
          }}
        />
      </PageWrapper>
    );
  }

  // Ingestion and its vision children belong to attachment chips, not agent work.
  const sourceTaskIds = new Set([
    ...projection.sources.flatMap((source) => (source.taskId ? [source.taskId] : [])),
    ...(session?.tasks ?? [])
      .filter((task) =>
        [AUTHORING_TASK_KIND.SOURCE, AUTHORING_TASK_KIND.SOURCE_VISION].some(
          (kind) => kind === task.kind,
        ),
      )
      .map((task) => task.taskId),
  ]);
  const assetPurposeByTaskId = new Map(
    projection.assetTasks.map(({ taskId, request }) => [taskId, request.purpose]),
  );
  const agentTasks = attachAuthoringWorkProgress(
    session?.tasks.filter(
      (task) =>
        !sourceTaskIds.has(task.taskId) &&
        (task.kind !== AUTHORING_TASK_KIND.ROUTE || task.status === AUTHORING_TASK_STATUS.FAILED),
    ) ?? [],
    session?.records ?? [],
  ).map((task) => {
    const assetPurpose = assetPurposeByTaskId.get(task.taskId);
    return assetPurpose ? { ...task, assetPurpose } : task;
  });
  const knownTaskLabels = Object.fromEntries([
    ...projection.proposals.flatMap((proposal) =>
      proposal.taskId ? [[proposal.taskId, proposal.summary]] : [],
    ),
    ...projection.previews.flatMap((preview) => {
      const title = preview.lessonTitle ?? preview.title;
      return title ? [[preview.taskId, title]] : [];
    }),
  ]);
  const taskLabels = authoringTaskDisplayLabels(agentTasks, knownTaskLabels, t);
  const turnByRequestId = new Map(visibleTurns.map((turn) => [turn.requestId, turn]));
  const taskById = new Map((session?.tasks ?? []).map((task) => [task.taskId, task]));
  const activeTurnRequestIds = authoringChat.awaitingRequestReceipt
    ? new Set<string>()
    : activeAssistantRequestIds(session?.turns, projection.conversation, authoringChat.messages);
  const requestCanStillRun = (requestId: string) => {
    const turn = turnByRequestId.get(requestId);
    return (
      !turn ||
      [AUTHORING_TURN_STATUS.QUEUED, AUTHORING_TURN_STATUS.RUNNING].some(
        (value) => value === turn.status,
      )
    );
  };
  const confirmedProposalIds = new Set(appliedProposalIds);
  for (const proposal of projection.proposals) {
    if (proposal.decision === PROPOSAL_DECISION.APPLIED) confirmedProposalIds.add(proposal.id);
  }
  const chatMessages = authoringChat.messages.map((message) => {
    if (message.role !== "assistant") return message;
    const parts = message.parts.filter((part) => {
      if (part.type !== "data-authoringPart") return true;
      const task = part.data.taskId ? taskById.get(part.data.taskId) : undefined;
      // The proposal's readiness notice expires on confirmed apply, even if the
      // final chat receipt arrives later. Other tasks in this turn may still need review.
      if (
        part.data.partKind === AUTHORING_PART_KIND.TEXT &&
        part.data.status === AUTHORING_PART_STATUS.COMPLETED &&
        task?.outputId &&
        task.requestId === part.data.requestId &&
        part.data.partId === `assistant:${task.taskId}:completion` &&
        confirmedProposalIds.has(task.outputId)
      ) {
        return false;
      }

      // A restored tool start can outlive its owner when the terminal tool event was missed.
      if (
        part.data.partKind !== AUTHORING_PART_KIND.TOOL ||
        part.data.tool?.status !== AUTHORING_TOOL_STATUS.STARTED
      ) {
        return true;
      }
      if (task) {
        return ![
          AUTHORING_TASK_STATUS.SUCCEEDED,
          AUTHORING_TASK_STATUS.FAILED,
          AUTHORING_TASK_STATUS.SUPERSEDED,
          AUTHORING_TASK_STATUS.STOPPED,
        ].some((status) => status === task.status);
      }

      const turn = turnByRequestId.get(part.data.requestId);
      if (!turn || part.data.updatedSequence > turn.updatedSequence) return true;
      return ![
        AUTHORING_TURN_STATUS.COMPLETED,
        AUTHORING_TURN_STATUS.FAILED,
        AUTHORING_TURN_STATUS.STOPPED,
      ].some((status) => status === turn.status);
    });
    return parts.length === message.parts.length ? message : { ...message, parts };
  });
  const canonicalTools = canonicalToolTaskState(chatMessages);
  const chatRequestId = activeChatRequestId(authoringChat.messages, authoringChat.status);
  const chatIsProcessing = chatRequestId !== null || activeTurnRequestIds.size > 0;
  // Requests whose work already has a visible task: Live work shows them, so the standalone
  // "..." indicator below must not repeat the same status for the same task.
  const requestIdsWithVisibleTask = new Set(
    agentTasks
      .filter(
        (task) =>
          [AUTHORING_TASK_STATUS.QUEUED, AUTHORING_TASK_STATUS.RUNNING].some(
            (value) => value === task.status,
          ) &&
          requestCanStillRun(task.requestId) &&
          activeTurnRequestIds.has(task.requestId) &&
          !isDuplicateResearchTask(
            task,
            canonicalTools.taskIdsByRequest.get(task.requestId) ?? new Set<string>(),
          ),
      )
      .map((task) => task.requestId),
  );
  const pendingAssistantTasks: { taskId: string; requestId: string; phaseLabel?: string }[] = [];
  activeTurnRequestIds.forEach((requestId) => {
    if (requestIdsWithVisibleTask.has(requestId)) return;
    if (canonicalTools.activeRequestIds.has(requestId)) return;
    pendingAssistantTasks.push({
      taskId: `turn-${requestId}`,
      requestId,
      phaseLabel: t("courseAuthoring.conversation.preparingResponse"),
    });
  });
  if (
    chatRequestId &&
    !pendingAssistantTasks.some((task) => task.requestId === chatRequestId) &&
    !requestIdsWithVisibleTask.has(chatRequestId) &&
    !canonicalTools.activeRequestIds.has(chatRequestId)
  ) {
    pendingAssistantTasks.push({
      taskId: `chat-${chatRequestId}`,
      requestId: chatRequestId,
      phaseLabel: t("courseAuthoring.conversation.preparingResponse"),
    });
  }
  const workParts = projectAuthoringTimeline(chatMessages).filter(
    (item): item is Extract<AuthoringTimelineItem<unknown>, { kind: "part" }> =>
      item.kind === "part",
  );
  const livePlans = workParts.flatMap((item) =>
    item.part.data.partKind === AUTHORING_PART_KIND.TEXT && item.part.data.planSteps?.length
      ? [
          {
            id: item.part.data.partId,
            requestId: item.requestId,
            taskId: item.part.data.taskId ?? null,
            partId: item.part.data.partId,
            firstSequence: item.part.data.firstSequence,
            message: item.part.data.text ?? "",
            planSteps: item.part.data.planSteps,
          },
        ]
      : [],
  );
  const livePlanPartIds = new Set(livePlans.map((plan) => plan.partId));
  const plans = [
    ...livePlans,
    ...projection.assistantMessages.flatMap((message) =>
      message.requestId && message.planSteps?.length && !livePlanPartIds.has(message.partId ?? "")
        ? [
            {
              id: message.id,
              requestId: message.requestId,
              taskId: message.taskId,
              partId: message.partId ?? null,
              firstSequence:
                workParts.find((item) => item.part.data.partId === message.partId)?.part.data
                  .firstSequence ?? message.firstSequence,
              message: message.message,
              planSteps: message.planSteps,
            },
          ]
        : [],
    ),
  ];
  const coverIds = new Set<string>();
  if (isDraft) {
    for (const proposal of projection.proposals) {
      if (isCourseCreationApplied(proposal, applicationStatusByProposalId[proposal.id])) continue;
      const creation = proposal.operations.find(
        (operation) => operation.type === AUTHORING_OPERATION_TYPE.COURSE_CREATE,
      );
      const coverId = creation?.payload.thumbnailAssetId;
      if (typeof coverId === "string") coverIds.add(coverId);
    }
  }
  const coverTasks = completedCoverTaskIds(projection.assetTasks, coverIds);
  const activityAssets = projection.assetTasks.filter((asset) => !coverTasks.has(asset.taskId));
  const activityTasks = agentTasks.filter((task) => {
    if (coverTasks.has(task.taskId)) return false;
    const toolTaskIds = canonicalTools.taskIdsByRequest.get(task.requestId) ?? new Set<string>();
    return !isDuplicateResearchTask(task, toolTaskIds);
  });
  const toolParts = workParts.filter(
    (item) => item.part.data.partKind === AUTHORING_PART_KIND.TOOL && item.part.data.tool,
  );
  const requestIdsWithWork = new Set([
    ...activityTasks.map((task) => task.requestId),
    ...activityAssets.flatMap((asset) => {
      const task = taskById.get(asset.taskId);
      return task && !sourceTaskIds.has(task.taskId) ? [task.requestId] : [];
    }),
    ...toolParts.map((item) => item.requestId),
  ]);
  const taskActivities = [...requestIdsWithWork].flatMap((requestId) => {
    const requestTasks = activityTasks.filter((task) => task.requestId === requestId);
    const assetTasks = activityAssets.filter(
      (asset) => taskById.get(asset.taskId)?.requestId === requestId,
    );
    const requestWorkParts = workParts.filter((item) => item.requestId === requestId);
    const hasLessonWork =
      requestWorkParts.some((item) => item.part.data.partKind === AUTHORING_PART_KIND.PROPOSAL) &&
      requestTasks.some((task) =>
        [AUTHORING_TASK_KIND.DETAILED_PLAN, AUTHORING_TASK_KIND.LESSON].some(
          (kind) => kind === task.kind,
        ),
      );
    const stages = hasLessonWork
      ? [
          {
            phase: AUTHORING_WORK_PROGRESS_STAGE.OUTLINE,
            tasks: requestTasks.filter(
              (task) =>
                ![AUTHORING_TASK_KIND.DETAILED_PLAN, AUTHORING_TASK_KIND.LESSON].some(
                  (kind) => kind === task.kind,
                ),
            ),
          },
          {
            phase: "lessons",
            tasks: requestTasks.filter((task) =>
              [AUTHORING_TASK_KIND.DETAILED_PLAN, AUTHORING_TASK_KIND.LESSON].some(
                (kind) => kind === task.kind,
              ),
            ),
          },
        ]
      : [{ phase: "request", tasks: requestTasks }];
    const outlineProposals = requestWorkParts.filter((item) => {
      if (item.part.data.partKind !== AUTHORING_PART_KIND.PROPOSAL) return false;
      const proposalTask = taskById.get(item.part.data.taskId ?? "");
      return (
        proposalTask?.kind !== AUTHORING_TASK_KIND.LESSON &&
        proposalTask?.kind !== AUTHORING_TASK_KIND.DETAILED_PLAN
      );
    });
    const outlineSequence = outlineCompletionSequence(
      outlineProposals.map((item) => item.part.data),
      requestWorkParts.map((item) => item.part.data),
    );
    return stages.flatMap(({ phase, tasks }) => {
      if (tasks.length === 0 && (phase !== "lessons" || assetTasks.length === 0)) return [];
      const stageTaskIds = new Set(tasks.map((task) => task.taskId));
      const taskSequences = Object.fromEntries(
        tasks.map((task) => [
          task.taskId,
          Math.min(
            ...requestWorkParts
              .filter((item) => item.part.data.taskId === task.taskId)
              .map((item) => item.part.data.firstSequence),
          ),
        ]),
      );
      const tools = toolParts
        .filter(
          (item) =>
            item.requestId === requestId &&
            (phase === "request" ||
              (item.part.data.taskId && stageTaskIds.has(item.part.data.taskId)) ||
              (phase === AUTHORING_WORK_PROGRESS_STAGE.OUTLINE && !item.part.data.taskId)),
        )
        .flatMap((item) =>
          item.part.data.tool
            ? [
                {
                  tool: item.part.data.tool,
                  taskId: item.part.data.taskId ?? undefined,
                  taskLabel: item.part.data.taskId ? taskLabels[item.part.data.taskId] : undefined,
                  sequence: item.part.data.firstSequence,
                },
              ]
            : [],
        );
      const firstWorkSequence = Math.min(
        ...requestWorkParts
          .filter((item) => item.part.data.taskId && stageTaskIds.has(item.part.data.taskId))
          .map((item) => item.part.data.firstSequence),
      );
      const planSequence = plans.find((plan) => plan.requestId === requestId)?.firstSequence;
      const initialSequence = Number.isFinite(firstWorkSequence)
        ? Math.max(firstWorkSequence, planSequence ?? firstWorkSequence)
        : (planSequence ?? Number.POSITIVE_INFINITY);
      let sequence = initialSequence;
      if (phase === "lessons" && Number.isFinite(outlineSequence)) {
        sequence = outlineSequence + 0.5;
      }
      const pictures =
        phase === "lessons" || phase === "request"
          ? readyPictures(assetTasks, omittedOptionalAssetIds)
          : [];
      return {
        taskId: `request-${requestId}-${phase}`,
        requestId,
        sequence: Number.isFinite(sequence) ? sequence : undefined,
        toolsIncluded: true,
        content: (
          <>
            <AuthoringActivityRail
              key={`activity-${requestId}-${phase}`}
              compact
              tasks={tasks}
              tools={tools}
              taskSequences={taskSequences}
              taskLabels={taskLabels}
              questions={[]}
              assetTasks={phase === "lessons" || phase === "request" ? assetTasks : []}
              applications={[]}
              connection={connection}
              busy={busy}
              onRetry={(retryTaskId) => command({ action: "task.retry", targetId: retryTaskId })}
              onStopRequest={(requestId) =>
                command({ action: "request.stop", targetId: requestId })
              }
              onDiscardRequest={(requestId) =>
                command({ action: "request.discard", targetId: requestId })
              }
              onAnswer={answerQuestion}
              onAssetAction={actOnAsset}
              omittedOptionalAssetIds={omittedOptionalAssetIds}
              onRestoreAsset={(assetId) =>
                setOmittedOptionalAssetIds((current) => current.filter((id) => id !== assetId))
              }
              onSkipAsset={(assetId) =>
                setOmittedOptionalAssetIds((current) =>
                  current.includes(assetId) ? current : [...current, assetId],
                )
              }
            />
            {pictures.length > 0 && <AuthoringImagePreviews pictures={pictures} />}
          </>
        ),
      };
    });
  });
  const previewByPartId = new Map<string, React.ReactNode>();
  for (const message of projection.assistantMessages) {
    if (message.imagePreview && message.partId) {
      previewByPartId.set(
        message.partId,
        <AuthoringImagePreviews
          partId={message.partId}
          preview={message.imagePreview}
          pictures={readyPictures(projection.assetTasks, omittedOptionalAssetIds)}
        />,
      );
    }
  }

  const pendingDraftQuestions = projection.questions.filter((question) => {
    const task = taskById.get(question.taskId);
    return (
      isDraft &&
      !question.answered &&
      !question.imageLookup &&
      question.capability === null &&
      task?.kind === AUTHORING_TASK_KIND.ROUTE &&
      task.status === AUTHORING_TASK_STATUS.WAITING_AUTHOR
    );
  });
  const draftQuestion = pendingDraftQuestions.length === 1 ? pendingDraftQuestions[0] : undefined;
  const questionsByRequest = projection.questions.reduce<Record<string, QuestionView[]>>(
    (groups, question) => {
      if (!question.requestId) return groups;
      groups[question.requestId] = [...(groups[question.requestId] ?? []), question];
      return groups;
    },
    {},
  );
  const visibleTasks = (session?.tasks ?? []).filter((task) => !sourceTaskIds.has(task.taskId));
  const generationPending = (requestId: string, inspectPendingMedia = false) =>
    requestGenerationPending(
      session?.tasks ?? [],
      requestId,
      projection.proposals,
      projection.assetTasks,
      omittedOptionalAssetIds,
      inspectPendingMedia,
    );
  const requestIdByTaskId = new Map(visibleTasks.map((task) => [task.taskId, task.requestId]));
  const proposalsByRequest = projection.proposals.reduce<Map<string, ProposalView[]>>(
    (groups, proposal) => {
      const requestId = proposal.taskId ? requestIdByTaskId.get(proposal.taskId) : undefined;
      if (!requestId) return groups;
      groups.set(requestId, [...(groups.get(requestId) ?? []), proposal]);
      return groups;
    },
    new Map(),
  );
  const firstMediaBlocker = (
    proposals: ProposalView[],
    omittedAssetIds = omittedOptionalAssetIds,
  ) =>
    mediaApplyBlockers(
      reviewMediaAssets(
        proposals.filter(
          (proposal) =>
            proposal.decision === PROPOSAL_DECISION.PENDING ||
            proposal.decision === PROPOSAL_DECISION.ACCEPTED,
        ),
      ),
      projection.assetTasks,
      projection.readyAssetIds,
      omittedAssetIds,
    )[0];
  const pendingApplyBlocked = Boolean(
    pendingApplyRequest &&
      applyState !== AUTHORING_APPLY_STATE.SYNCHRONIZING &&
      firstMediaBlocker(
        projection.proposals.filter((proposal) =>
          pendingApplyRequest.proposalIds.includes(proposal.id),
        ),
        pendingApplyRequest.omitOptionalAssetIds,
      ),
  );
  if (openingCourse && !accessUnavailable) {
    return (
      <div role="status" className="flex h-full items-center justify-center gap-2 text-sm">
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
        {t("courseAuthoring.draft.creatingCourse")}
      </div>
    );
  }

  const renderCourseCreation = (
    proposal: ProposalView,
    waiting: boolean,
    onDiscard: (proposal: ProposalView) => Promise<void>,
  ) => {
    const applicationStatus = applicationStatusByProposalId[proposal.id];
    if (!isDraft && !isCourseCreationApplied(proposal, applicationStatus)) return null;
    const operation = proposal.operations.find(
      (operation) => operation.type === AUTHORING_OPERATION_TYPE.COURSE_CREATE,
    );
    if (!operation) return null;
    return (
      <CourseCreationProposal
        key={proposal.id}
        courseId={id}
        sessionId={sessionId}
        operation={operation}
        proposal={proposal}
        readyAssetIds={projection.readyAssetIds}
        applicationStatus={applicationStatus}
        waiting={waiting}
        busy={reviewBusy}
        onCreate={() => applyProposal(proposal)}
        onDiscard={() => onDiscard(proposal)}
        onRetry={
          applicationStatus === PROPOSAL_APPLICATION_STATUS.FAILED && pendingApplyRequest
            ? () => void retryPendingApply()
            : undefined
        }
      />
    );
  };
  const proposalById = Object.fromEntries(
    projection.proposals.flatMap((proposal) => {
      const requestId = proposal.taskId ? requestIdByTaskId.get(proposal.taskId) : undefined;
      if (requestId && proposalsByRequest.has(requestId)) return [];
      const applicationStatus = applicationStatusByProposalId[proposal.id];
      const canRetryApplication =
        (applicationStatus === PROPOSAL_APPLICATION_STATUS.FAILED ||
          applicationStatus === PROPOSAL_APPLICATION_STATUS.SYNCHRONIZING) &&
        pendingApplyRequest !== null;
      return [
        [
          proposal.id,
          renderCourseCreation(proposal, false, (item) => decideProposal(item, false)) ?? (
            <ProposalGroup
              key={proposal.id}
              requestId={proposal.id}
              proposals={[proposal]}
              courseChapters={context?.chapters}
              busy={reviewBusy}
              generationPending={Boolean(requestId && generationPending(requestId))}
              onReview={() => previewProposalInCurriculum(proposal)}
              onDiscard={() => void decideProposal(proposal, false)}
              targetLabelById={targetLabelById}
              applicationStatusByProposalId={applicationStatusByProposalId}
              onRetryApply={canRetryApplication ? () => void retryPendingApply() : undefined}
              retryDisabled={busy || applyMutation.isPending || pendingApplyBlocked}
              mediaBlockerKey={firstMediaBlocker([proposal])?.messageKey}
            />
          ),
        ],
      ];
    }),
  );
  const proposalGroups = [...proposalsByRequest.entries()].flatMap(
    ([requestId, requestProposals]) => {
      const waiting = generationPending(requestId);
      const courseCreationGroups = [];
      const changeProposals: ProposalView[] = [];
      for (const proposal of requestProposals) {
        const card = renderCourseCreation(proposal, waiting, (item) =>
          reviewGroupAndApply(requestId, requestProposals, [], {
            rejectedProposalIds: [item.id],
          }),
        );
        if (card && proposal.taskId) {
          courseCreationGroups.push({
            taskId: proposal.taskId,
            requestId,
            proposalIds: [proposal.id],
            content: card,
          });
        } else {
          changeProposals.push(proposal);
        }
      }
      const firstChangeTaskId = changeProposals[0]?.taskId;
      if (!firstChangeTaskId) return courseCreationGroups;
      return [
        ...courseCreationGroups,
        {
          taskId: firstChangeTaskId,
          requestId,
          proposalIds: changeProposals.map((proposal) => proposal.id),
          outlineTaskIds: changeProposals.flatMap((proposal) =>
            proposal.outline?.length && !proposal.operations.length && proposal.taskId
              ? [proposal.taskId]
              : [],
          ),
          content: (
            <ProposalGroup
              key={`proposal-group-${requestId}`}
              requestId={requestId}
              proposals={changeProposals}
              courseChapters={context?.chapters}
              busy={reviewBusy}
              generationPending={generationPending(requestId, true)}
              onReview={(focusProposalId) =>
                previewProposalGroupInCurriculum(requestId, changeProposals, focusProposalId)
              }
              onDiscard={() =>
                void reviewGroupAndApply(requestId, changeProposals, [], {
                  rejectedProposalIds: changeProposals.map((proposal) => proposal.id),
                }).catch(() => undefined)
              }
              targetLabelById={targetLabelById}
              applicationStatusByProposalId={applicationStatusByProposalId}
              onRetryApply={pendingApplyRequest ? () => void retryPendingApply() : undefined}
              retryDisabled={busy || applyMutation.isPending || pendingApplyBlocked}
              mediaBlockerKey={firstMediaBlocker(changeProposals)?.messageKey}
            />
          ),
        },
      ];
    },
  );

  return (
    <PageWrapper
      isBarebones
      data-testid={COURSE_AUTHORING_HANDLES.ROOT}
      wrapperClassName={cn("min-h-0 bg-white [&>div]:min-h-0", {
        "h-full": embedded,
        "h-[calc(100dvh-64px)]": !embedded,
      })}
      className="flex min-h-0 flex-1 flex-col px-4 py-3 md:px-6"
    >
      {!embedded && (
        <header className="mb-3 flex shrink-0 items-center">
          <Button
            asChild
            variant="ghost"
            size="icon"
            aria-label={t("courseAuthoring.conversation.back")}
          >
            <Link to={`/admin/beta-courses/${id}`}>
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
        </header>
      )}

      {(session || accessUnavailable) && (
        <AuthoringConnectionNotice
          connection={displayedConnection}
          onReconnect={() => setReconnectAttempt((attempt) => attempt + 1)}
        />
      )}

      {!accessUnavailable && (!session || (!isDraft && !context)) && <LoadingState />}
      {!accessUnavailable && session && (isDraft || context) && (
        <CourseGenerationInteraction
          hasExistingContent={Boolean(context?.chapters.length)}
          hasWork={
            Boolean(handoffHistory?.length || restoredHandoff) ||
            projection.requests.length > 0 ||
            agentTasks.length > 0 ||
            projection.assistantMessages.length > 0 ||
            authoringChat.messages.length > 0 ||
            projection.proposals.length > 0 ||
            projection.previews.length > 0
          }
          activity={null}
          history={
            <>
              <CreatorHandoffHistory history={handoffHistory} />
              {restoredHandoff && <RestoredHandoffHistory {...restoredHandoff} />}
              {(olderPages?.at(-1)?.hasMore ?? session.hasMoreTurns) && (
                <div className="flex justify-center py-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={historyQuery.isFetchingNextPage}
                    onClick={() => void historyQuery.fetchNextPage()}
                  >
                    {t("courseAuthoring.conversation.loadEarlierMessages")}
                  </Button>
                </div>
              )}
              <ImageLookupContext.Provider
                value={{
                  sessionId,
                  course: context ?? { language, courseId: id, chapters: [] },
                  galleryReply,
                  previewedImages,
                  web: (projection.sourcePolicy ?? freshSessionPolicy).webEnabled,
                  requests: projection.requests,
                  sources: projection.sources,
                  upload: async (file) => (await uploadMutation.mutateAsync(file)).sourceVersionId,
                }}
              >
                <AuthoringAssistantMessages
                  chatMessages={chatMessages}
                  pendingTasks={pendingAssistantTasks}
                  taskActivities={taskActivities}
                  previewByPartId={previewByPartId}
                  taskLabels={taskLabels}
                  plans={plans}
                  proposalById={proposalById}
                  proposalGroups={proposalGroups}
                  questionsByRequest={questionsByRequest}
                  onAnswerQuestion={answerQuestion}
                  sources={projection.sources}
                  chatError={authoringChat.error}
                  onRetryChat={() => void authoringChat.retryLatestRequest()}
                />
              </ImageLookupContext.Provider>
            </>
          }
          composer={
            <AuthoringBriefPanel
              sourceFocus={sourceFocus}
              initialInstruction={projection.requests.length ? undefined : initialInstruction}
              course={context ?? { language: session.language, chapters: [] }}
              initialSourcePolicy={projection.sourcePolicy}
              sourcePolicySequence={projection.sourcePolicySequence}
              sources={projection.sources}
              sourceRefreshes={projection.sourceRefreshes}
              onRefreshSource={refreshSource}
              sessionId={session.sessionId}
              reasoningControlAvailable={session.reasoningControlAvailable}
              disabled={session.status === AUTHORING_SESSION_STATUS.DISCARDED}
              isSubmitting={chatIsProcessing}
              hasActiveGeneration={
                session.status === AUTHORING_SESSION_STATUS.ACTIVE && chatIsProcessing
              }
              onStopGeneration={() => {
                command({ action: "session.stop" });
                authoringChat.stop();
              }}
              onSubmit={async (request) => {
                if (
                  !request.attachedSourceVersionIds?.length &&
                  galleryReply.current?.(request.instruction)
                )
                  return;
                await authoringChat.sendRequest(request);
              }}
              onAnswerWithFiles={
                draftQuestion
                  ? (answer, policy) => answerQuestion(draftQuestion, answer, policy)
                  : undefined
              }
              onSelectSources={selectSources}
              onUploadSource={async (file) =>
                (await uploadMutation.mutateAsync(file)).sourceVersionId
              }
              isUploadingSource={uploadMutation.isPending}
            />
          }
          review={
            <ProposalReview
              compact
              showRequests={false}
              requests={projection.requests}
              tasks={agentTasks}
              proposals={projection.proposals}
              selectedProposalIds={selectedProposalIds}
              onSelectedProposalIdsChange={setSelectedProposalIds}
              renderCards={false}
              busy={busy || applyMutation.isPending}
              onAccept={applyProposal}
              onReject={(proposal) => decideProposal(proposal, false)}
              onRegenerate={regenerateProposal}
              onApply={applySelected}
              applyState={applyState}
              autoApplyReadyContent={false}
              attemptedTargetIds={[...attemptedTargetIds]}
              targetLabelById={targetLabelById}
              applicationStatusByProposalId={applicationStatusByProposalId}
              readyAssetIds={projection.readyAssetIds}
              failedOptionalAssetIds={projection.assetTasks
                .filter(
                  (asset) =>
                    asset.status === AUTHORING_TASK_STATUS.FAILED &&
                    !asset.request.required &&
                    asset.request.purpose !== "podcast" &&
                    !asset.ready,
                )
                .map((asset) => asset.request.assetId)}
              omittablePodcastAssetIds={omittablePodcastAssetIds(projection.assetTasks)}
              omittedOptionalAssetIds={omittedOptionalAssetIds}
              onOmittedOptionalAssetIdsChange={setOmittedOptionalAssetIds}
            />
          }
          activityAndQuestions={null}
        />
      )}
    </PageWrapper>
  );
};

export function CourseGenerationSession(
  props: React.ComponentProps<typeof CourseGenerationWorkspace>,
) {
  return (
    <PersonScope surface="courses" scopeId={props.sessionId}>
      <CourseGenerationWorkspace {...props} />
    </PersonScope>
  );
}
