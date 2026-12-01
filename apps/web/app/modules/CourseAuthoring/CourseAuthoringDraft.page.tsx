import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "@remix-run/react";
import { PERMISSIONS } from "@repo/shared";
import { isAxiosError } from "axios";
import { LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { useOpenCourseAuthoringDraft } from "~/api/mutations/useOpenCourseAuthoringDraft";
import { useCurrentUserSuspense } from "~/api/queries";
import { useCourseHandoff } from "~/api/queries/liveCreators/useCourseHandoff";
import { useCourseAuthoringSessionQuery } from "~/api/queries/useCourseAuthoringSessionQuery";
import { useLumaConfigured } from "~/api/queries/useLumaConfigured";
import { Button } from "~/components/ui/button";
import { usePermissions } from "~/hooks/usePermissions";
import {
  AI_COURSE_CREATION_PATH,
  STANDARD_COURSE_CREATION_PATH,
  withAddCourseContext,
} from "~/modules/Admin/AddCourse/utils/addCourseOrigin";
import { useLanguageStore } from "~/modules/Dashboard/Settings/Language/LanguageStore";
import { setPageTitle } from "~/utils/setPageTitle";

import {
  isCompletedAuthoringDraft,
  isUnavailableAuthoringSession,
} from "./authoringSessionRecovery";
import {
  authoringSessionCreateCommandKey,
  authoringSessionSelectionKey,
  getOrCreateAuthoringSessionCommand,
  readAuthoringSessionSelection,
  writeAuthoringSessionSelection,
} from "./authoringSessionSelection";
import { useVisibleAuthoringSession } from "./authoringSessionVisibility";
import { AUTHORING_SESSION_STATUS } from "./courseAuthoring.constants";
import { CourseGenerationSession } from "./CourseGenerationSession";
import { readCourseHandoffAnchor, writeCourseHandoffAnchor } from "./courseHandoffAnchor";

import type { MetaFunction } from "@remix-run/react";

export const meta: MetaFunction = ({ matches }) =>
  setPageTitle(matches, "adminCourseTypeSelector.ai.title");

/** Opens a native course editor only after the attached ID is present in the durable snapshot. */
const DraftWorkspace = ({ draftId, sessionId }: { draftId: string; sessionId: string }) => {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const location = useLocation();
  const uiLanguage = useLanguageStore((state) => state.language);
  const selectorPath = withAddCourseContext(STANDARD_COURSE_CREATION_PATH, params);
  const { hasAccess: canEditCourse } = usePermissions({
    required: [PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN],
  });
  const { data, error, refetch } = useCourseAuthoringSessionQuery(draftId, sessionId);
  useVisibleAuthoringSession(draftId, sessionId);

  const anchor =
    readCourseHandoffAnchor(params, sessionId) ??
    (location.state?.threadId && location.state?.messageId
      ? { threadId: location.state.threadId, messageId: location.state.messageId }
      : undefined);
  const refetchDraft = useCallback(() => void refetch(), [refetch]);
  const attachedCourse = data && data.courseId !== draftId ? data : null;
  if (isCompletedAuthoringDraft(error) || (attachedCourse && !canEditCourse)) {
    return (
      <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center gap-3 px-6 text-center">
        <h1 className="h3">{t("courseAuthoring.draft.courseCreated")}</h1>
        <Button asChild>
          <Link to={selectorPath} replace>
            {t("adminCourseTypeSelector.back")}
          </Link>
        </Button>
      </div>
    );
  }
  if (attachedCourse) {
    const destination = new URLSearchParams({ sessionId, language: attachedCourse.language });
    writeCourseHandoffAnchor(destination, sessionId, anchor);
    return (
      <Navigate
        replace
        to={`/admin/beta-courses/${encodeURIComponent(attachedCourse.courseId)}/authoring?${destination}`}
      />
    );
  }

  if (data?.status === AUTHORING_SESSION_STATUS.DISCARDED || isUnavailableAuthoringSession(error)) {
    return (
      <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center gap-3 px-6 text-center">
        <h1 className="h3">{t("courseAuthoring.draft.expiredTitle")}</h1>
        <p className="text-neutral-700">{t("courseAuthoring.draft.expiredBody")}</p>
        <Button asChild>
          <Link to={withAddCourseContext(AI_COURSE_CREATION_PATH, params)} replace>
            {t("courseAuthoring.draft.startAgain")}
          </Link>
        </Button>
      </div>
    );
  }

  const draft = {
    courseId: draftId,
    sessionId,
    language: data?.language ?? uiLanguage,
    embedded: true,
    isDraft: true,
    onSessionUnavailable: refetchDraft,
    onPermissionRevoked: refetchDraft,
  };
  if (anchor)
    return (
      <CourseHandoffDraft
        draft={draft}
        threadId={anchor.threadId}
        messageId={anchor.messageId}
        brief={location.state?.creatorBrief}
        sourceFocus={location.state?.sourceFocus === true}
      />
    );
  return (
    <CourseGenerationSession
      initialInstruction={
        typeof location.state?.creatorBrief === "string" ? location.state.creatorBrief : undefined
      }
      {...draft}
    />
  );
};

function CourseHandoffDraft({
  draft,
  threadId,
  messageId,
  brief,
  sourceFocus,
}: {
  draft: React.ComponentProps<typeof CourseGenerationSession>;
  threadId: string;
  messageId: string;
  brief: string;
  sourceFocus: boolean;
}) {
  const { t } = useTranslation();
  const history = useCourseHandoff(threadId, messageId);
  if (history.isError)
    return (
      <div role="alert" className="space-y-2 p-4">
        {t("liveCreator.failed")}{" "}
        <Button onClick={() => void history.refetch()}>{t("competencies.retry")}</Button>
      </div>
    );
  if (!history.data) return <p role="status">{t("automations.loading")}</p>;
  const name = "Mentingo AI - " + messageId + ".txt";
  const text = history.data
    .map(
      (turn) =>
        t(turn.role === "user" ? "liveCreator.you" : "navigationSideBar.aiAssistant") +
        "\n" +
        turn.text,
    )
    .join("\n\n");
  return (
    <CourseGenerationSession
      {...draft}
      initialInstruction={brief}
      sourceFocus={sourceFocus}
      handoffHistory={history.data}
      conversationSource={{ name, text }}
    />
  );
}

/** Starts one draft per visit, recovering the same command if the first response is lost. */
const StartDraft = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const { data: actor } = useCurrentUserSuspense();
  const language = useLanguageStore((state) => state.language);
  const { mutate: openDraft, isError } = useOpenCourseAuthoringDraft(language);
  const requestedRef = useRef(false);
  const commandKey = authoringSessionCreateCommandKey(
    authoringSessionSelectionKey(
      `new-draft:${actor.id}`,
      language,
      actor.supportContext?.targetTenantId,
    ),
  );
  const draftPath = withAddCourseContext(AI_COURSE_CREATION_PATH, params);
  const start = useCallback(() => {
    const commandId = getOrCreateAuthoringSessionCommand(commandKey);
    const clearPendingCommand = () => {
      if (readAuthoringSessionSelection(commandKey) === commandId)
        writeAuthoringSessionSelection(commandKey, null);
    };
    openDraft(commandId, {
      onError: (error) => {
        if (isAxiosError(error) && error.response?.status === 410) clearPendingCommand();
      },
      onSuccess: (session) => {
        clearPendingCommand();
        const destination = new URL(draftPath, window.location.origin);
        destination.searchParams.set("draftId", session.courseId);
        destination.searchParams.set("sessionId", session.sessionId);
        writeCourseHandoffAnchor(destination.searchParams, session.sessionId, location.state);
        navigate(`${destination.pathname}${destination.search}`, {
          replace: true,
          state: location.state,
        });
      },
    });
  }, [commandKey, draftPath, navigate, openDraft, location.state]);

  useEffect(() => {
    let cancelled = false;
    // Start after StrictMode's effect replay so the mutation observer stays subscribed.
    queueMicrotask(() => {
      if (cancelled || requestedRef.current) return;
      requestedRef.current = true;
      start();
    });
    return () => {
      cancelled = true;
    };
  }, [start]);

  return (
    <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center gap-3 px-6 text-center">
      {isError ? (
        <>
          <p role="alert" className="text-neutral-700">
            {t("courseAuthoring.draft.startFailed")}
          </p>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline">
              <Link to={withAddCourseContext(STANDARD_COURSE_CREATION_PATH, params)} replace>
                {t("adminCourseTypeSelector.back")}
              </Link>
            </Button>
            <Button onClick={start}>{t("courseAuthoring.conversation.retry")}</Button>
          </div>
        </>
      ) : (
        <p role="status" className="flex items-center gap-2 text-neutral-700">
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
          {t("courseAuthoring.draft.starting")}
        </p>
      )}
    </div>
  );
};

/** Checks the tenant capability before mounting draft queries and creation. */
const CourseAuthoringDraftPage = () => {
  const { t } = useTranslation();
  const { data: capability, isPending, isError, refetch } = useLumaConfigured();
  const [params] = useSearchParams();
  const draftId = params.get("draftId");
  const sessionId = params.get("sessionId");

  if (isPending) {
    return (
      <div className="flex h-full items-center justify-center">
        <p role="status" className="flex items-center gap-2 text-neutral-700">
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
          {t("courseAuthoring.draft.starting")}
        </p>
      </div>
    );
  }
  if (isError) {
    return (
      <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center gap-3 px-6 text-center">
        <p role="alert" className="text-neutral-700">
          {t("courseAuthoring.draft.startFailed")}
        </p>
        <Button onClick={() => void refetch()}>{t("courseAuthoring.conversation.retry")}</Button>
      </div>
    );
  }
  if (!capability?.courseGenerationEnabled) {
    return <Navigate replace to={withAddCourseContext(STANDARD_COURSE_CREATION_PATH, params)} />;
  }
  if (draftId && sessionId) {
    return (
      <DraftWorkspace key={`${draftId}:${sessionId}`} draftId={draftId} sessionId={sessionId} />
    );
  }
  return <StartDraft />;
};

export default CourseAuthoringDraftPage;
