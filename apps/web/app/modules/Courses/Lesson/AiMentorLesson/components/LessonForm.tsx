import {
  getUiMessageText,
  LEARNER_TRANSCRIPT_STATUSES,
  MESSAGE_ROLE,
  PERMISSIONS,
} from "@repo/shared";
import { Clock3, ExternalLink, MicOff, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useLumaConfigured } from "~/api/queries/useLumaConfigured";
import { AiChatGuidance } from "~/components/AiChatGuidance";
import { Button } from "~/components/ui/button";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";
import { LessonComposerCenterContent } from "~/modules/Courses/Lesson/AiMentorLesson/components/LessonComposerCenterContent";
import { LessonComposerLeftControl } from "~/modules/Courses/Lesson/AiMentorLesson/components/LessonComposerLeftControl";
import { LessonComposerRightControls } from "~/modules/Courses/Lesson/AiMentorLesson/components/LessonComposerRightControls";
import { LessonEmojiPicker } from "~/modules/Courses/Lesson/AiMentorLesson/components/LessonEmojiPicker";
import { VoiceMentorModeOverlay } from "~/modules/Courses/Lesson/AiMentorLesson/components/VoiceMentorModeOverlay";
import { VOICE_CONNECTION_STATE } from "~/modules/Voice/audio-stream.types";
import { useTranscription } from "~/modules/Voice/hooks/useTranscription";
import { useVoiceMentor } from "~/modules/Voice/hooks/useVoiceMentor";
import { useVoiceModeUIState } from "~/modules/Voice/hooks/useVoiceModeUIState";
import { acceptLearnerTranscriptRevision } from "~/modules/Voice/voice-mentor-presentation";

import { LEARNING_HANDLES } from "../../../../../../e2e/data/learning/handles";

import type { UIMessage } from "@ai-sdk/react";
import type { VoiceMentorTarget } from "@repo/shared";
import type { ChangeEvent, Dispatch, SetStateAction } from "react";
import type { LearnerTranscriptRevision } from "~/modules/Voice/voice-mentor-presentation.types";

const MENTOR_PLAYBACK_ACTIVITY_THRESHOLD = 0.01;

function VoiceAccessHelp() {
  const { t } = useTranslation();
  const { hasAccess } = usePermissions({ required: PERMISSIONS.SETTINGS_MANAGE });

  if (!hasAccess) return <p className="text-mds-text-secondary">{t("voiceLimits.contactAdmin")}</p>;

  return (
    <a
      href="/settings?tab=organization#voice-usage"
      target="_blank"
      rel="noopener noreferrer"
      className="mt-1 inline-flex items-center gap-1 font-medium text-primary underline underline-offset-4"
    >
      {t("voiceLimits.viewUsage")}
      <ExternalLink aria-hidden className="size-3.5" />
    </a>
  );
}

interface LessonFormProps {
  voiceTarget: VoiceMentorTarget;
  mentorName: string;
  mentorAvatarUrl?: string | null;
  handleSubmit: () => void;
  onLearnerTranscription?: (text: string, turnId?: string) => void;
  onMentorResponseDelta?: (text: string) => void;
  onMentorResponseCompleted?: (text: string) => void;
  onAudioOutputCompleted?: () => void;
  onAudioInterrupted?: () => void;
  input: string;
  handleInputChange: (e: ChangeEvent<HTMLInputElement> | ChangeEvent<HTMLTextAreaElement>) => void;
  setInput: Dispatch<SetStateAction<string>>;
  messages: UIMessage[];
  hasTaskDescription: boolean;
  taskDescription: string;
  onJudge: () => Promise<void>;
  isJudgePending: boolean;
  allowVoiceMentor?: boolean;
  allowJudge?: boolean;
  textReadOnly?: boolean;
  onVoiceActiveChange?: (active: boolean) => void;
  startInVoice?: boolean;
  compact?: boolean;
}

export const LessonForm = ({
  voiceTarget,
  mentorName,
  mentorAvatarUrl,
  handleSubmit,
  onLearnerTranscription,
  onMentorResponseDelta,
  onMentorResponseCompleted,
  onAudioOutputCompleted,
  onAudioInterrupted,
  input,
  handleInputChange,
  setInput,
  messages,
  hasTaskDescription,
  taskDescription,
  onJudge,
  isJudgePending,
  allowVoiceMentor = true,
  allowJudge = true,
  textReadOnly = false,
  onVoiceActiveChange,
  startInVoice = false,
  compact = false,
}: LessonFormProps) => {
  const { t } = useTranslation();
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showVoiceEntry, setShowVoiceEntry] = useState(startInVoice);
  const attemptedVoiceEntry = useRef(false);
  const dismissedVoiceEntry = useRef(false);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [isVoiceMentorAudioStarted, setIsVoiceMentorAudioStarted] = useState(false);
  const [isVoiceTurnPending, setIsVoiceTurnPending] = useState(false);
  const [isVoiceJudgePending, setIsVoiceJudgePending] = useState(false);
  const [voiceLevel, setVoiceLevel] = useState(0);
  const [mentorVoiceLevel, setMentorVoiceLevel] = useState(0);
  const [latestTranscript, setLatestTranscript] = useState<LearnerTranscriptRevision | null>(null);
  const [latestResponse, setLatestResponse] = useState("");
  const mentorPlaybackActiveRef = useRef(false);
  const { data: lumaConfigured } = useLumaConfigured();
  const canUseVoiceMentor = allowVoiceMentor && Boolean(lumaConfigured?.voiceMentorEnabled);
  const voiceModeUI = useVoiceModeUIState();
  const lastMentorMessage = [...messages]
    .reverse()
    .find((message) => message.role === MESSAGE_ROLE.MENTOR);
  const lastMentorResponse = lastMentorMessage ? getUiMessageText(lastMentorMessage) : "";

  const emojiRef = useRef<HTMLDivElement | null>(null);
  const hasTriggeredWelcomeRef = useRef(false);
  const triggerWelcomeMessageRef = useRef<(message: string) => Promise<boolean>>(async () => false);
  const toggleEmojiPicker = () => setShowEmojiPicker((prev) => !prev);

  const { startRecording, stopRecording, cancelTranscription } = useTranscription({
    setInput,
    onLevelChange: setVoiceLevel,
  });
  const {
    voiceNotice,
    dismissVoiceNotice,
    isRecording: isVoiceMentorMode,
    isStarting: isVoiceMentorStarting,
    isMuted: isVoiceMentorMuted,
    connectionState: voiceMentorConnectionState,
    startVoiceMentor,
    restartVoiceMentor,
    cancelVoiceMentor,
    triggerWelcomeMessage,
    setVoiceMentorMuted,
    mentorSpeechPresentation,
  } = useVoiceMentor({
    onVoiceBlocked: () => {
      setShowVoiceEntry(false);
      setIsVoiceMentorAudioStarted(false);
      setIsVoiceTurnPending(false);
      setVoiceLevel(0);
      setMentorVoiceLevel(0);
      voiceModeUI.onMicCaptureStopped();
      onAudioOutputCompleted?.();
    },
    voiceTarget,
    setInput,
    onLevelChange: setVoiceLevel,
    onLearnerTranscription: (revision) => {
      setIsVoiceTurnPending(true);
      setLatestTranscript((current) => acceptLearnerTranscriptRevision(current, revision));
      if (revision.status !== LEARNER_TRANSCRIPT_STATUSES.FINAL) {
        return;
      }

      setLatestResponse("");
      voiceModeUI.onLearnerTranscriptionReceived();
      onLearnerTranscription?.(revision.text, revision.turnId);
    },
    onMentorResponseDelta: (text) => {
      setLatestResponse((previous) => previous + text);
      onMentorResponseDelta?.(text);
    },
    onMentorResponseCompleted: (text) => {
      setIsVoiceTurnPending(false);
      setLatestResponse(text);
      onMentorResponseCompleted?.(text);
    },
    onAudioStarted: () => {
      setIsVoiceMentorAudioStarted(true);
    },
    onAudioOutputCompleted: () => {
      mentorPlaybackActiveRef.current = false;
      voiceModeUI.onAudioOutputCompleted(isVoiceMentorMode);
      onAudioOutputCompleted?.();
    },
    onAudioInterrupted: () => {
      mentorPlaybackActiveRef.current = false;
      voiceModeUI.onAudioInterrupted(isVoiceMentorMode);
      onAudioInterrupted?.();
    },
    onSpeechChunkSent: () => {
      voiceModeUI.onUserSpeechChunkSent();
    },
    onMentorAudioLevel: (level) => {
      setMentorVoiceLevel(level);

      if (level >= MENTOR_PLAYBACK_ACTIVITY_THRESHOLD) {
        if (!mentorPlaybackActiveRef.current) {
          mentorPlaybackActiveRef.current = true;
          voiceModeUI.onAudioPlaybackStarted();
        }
        return;
      }

      mentorPlaybackActiveRef.current = false;
    },
  });

  useEffect(() => {
    onVoiceActiveChange?.(isVoiceMentorMode || isVoiceMentorStarting);
  }, [isVoiceMentorMode, isVoiceMentorStarting, onVoiceActiveChange]);

  useEffect(() => {
    if (!showEmojiPicker) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) {
        setShowEmojiPicker(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showEmojiPicker]);

  useEffect(() => {
    triggerWelcomeMessageRef.current = triggerWelcomeMessage;
  }, [triggerWelcomeMessage]);

  useEffect(() => {
    if (!isVoiceMentorMode || !isVoiceMentorAudioStarted) {
      return;
    }

    if (hasTriggeredWelcomeRef.current) {
      return;
    }

    if (messages.length !== 1 || messages[0]?.role !== "assistant") {
      return;
    }

    hasTriggeredWelcomeRef.current = true;
    void triggerWelcomeMessageRef.current(getUiMessageText(messages[0]));
  }, [isVoiceMentorAudioStarted, isVoiceMentorMode, messages]);

  const startVoiceMode = async () => {
    if (isVoiceMentorMode) {
      const canceledMentor = await cancelVoiceMentor();
      if (canceledMentor) {
        voiceModeUI.onMicCaptureStopped();
      }
    }
    setShowEmojiPicker(false);
    const hasStarted = await startRecording();
    if (!hasStarted) return;

    setIsVoiceMode(true);
    setLatestTranscript(null);
    setLatestResponse("");
    mentorPlaybackActiveRef.current = false;
    voiceModeUI.onMicCaptureStarted();
  };

  const stopVoiceMode = async () => {
    await stopRecording();
    setIsVoiceMode(false);
    setVoiceLevel(0);
    setMentorVoiceLevel(0);
    voiceModeUI.onMicCaptureStopped();
  };

  const cancelVoiceMode = useCallback(async () => {
    await cancelTranscription();
    setIsVoiceMode(false);
    setVoiceLevel(0);
    setMentorVoiceLevel(0);
    voiceModeUI.onMicCaptureStopped();
  }, [cancelTranscription, voiceModeUI]);

  const startVoiceMentorMode = useCallback(async () => {
    if (!canUseVoiceMentor) {
      return;
    }

    if (isVoiceMode) {
      await cancelVoiceMode();
    }
    hasTriggeredWelcomeRef.current = false;
    setIsVoiceMentorAudioStarted(false);
    setMentorVoiceLevel(0);
    setShowEmojiPicker(false);
    setLatestTranscript(null);
    setLatestResponse(lastMentorResponse);
    setIsVoiceTurnPending(false);
    const started = await startVoiceMentor();
    if (!started) {
      return;
    }

    if (dismissedVoiceEntry.current) {
      await cancelVoiceMentor();
      return;
    }

    setShowVoiceEntry(false);
    voiceModeUI.onMicCaptureStarted();
  }, [
    canUseVoiceMentor,
    cancelVoiceMentor,
    cancelVoiceMode,
    isVoiceMode,
    lastMentorResponse,
    startVoiceMentor,
    voiceModeUI,
  ]);

  useEffect(() => {
    if (!showVoiceEntry || !canUseVoiceMentor || attemptedVoiceEntry.current) return;
    attemptedVoiceEntry.current = true;

    // A delayed navigation can outlive the dashboard click's browser activation.
    if (navigator.userActivation?.isActive === false) return;
    void startVoiceMentorMode();
  }, [canUseVoiceMentor, showVoiceEntry, startVoiceMentorMode]);

  const stopVoiceMentorMode = async () => {
    const canceled = await cancelVoiceMentor();
    if (!canceled) {
      return;
    }

    voiceModeUI.onMicCaptureStopped();
    setVoiceLevel(0);
    setMentorVoiceLevel(0);
    onAudioOutputCompleted?.();
  };

  const restartVoiceMentorMode = async () => {
    setIsVoiceMentorAudioStarted(false);
    setMentorVoiceLevel(0);
    mentorPlaybackActiveRef.current = false;
    setLatestTranscript(null);
    setLatestResponse(lastMentorResponse);
    setIsVoiceTurnPending(false);
    const restarted = await restartVoiceMentor();
    if (!restarted) {
      return;
    }

    voiceModeUI.onMicCaptureStarted();
  };

  const closeVoiceOverlay = async () => {
    if (showVoiceEntry) {
      dismissedVoiceEntry.current = true;
      setShowVoiceEntry(false);
    }
    if (isVoiceMentorMode) {
      await stopVoiceMentorMode();
      return;
    }

    if (isVoiceMode) {
      await cancelVoiceMode();
    }
  };

  const judgeVoiceMentorLesson = async () => {
    if (!allowJudge || isVoiceJudgePending || (voiceTarget.practiceSessionId && isVoiceTurnPending))
      return;

    setIsVoiceJudgePending(true);

    try {
      const canceled = await cancelVoiceMentor();
      if (!canceled) return;

      voiceModeUI.onMicCaptureStopped();
      setVoiceLevel(0);
      setMentorVoiceLevel(0);
      await onJudge();
    } finally {
      setIsVoiceJudgePending(false);
    }
  };

  const submitTextMessage = () => {
    if (!textReadOnly) handleSubmit();
  };

  const closingNotice =
    isVoiceMentorMode && voiceNotice === "grace" ? (
      <div className="flex items-start gap-3">
        <Clock3 aria-hidden className="mt-0.5 size-5 shrink-0" />
        <div>
          <strong>{t("voiceLimits.wrappingUp")}</strong>
          <p>
            {t("voiceLimits.grace")} {!textReadOnly && t("voiceLimits.afterGrace")}
          </p>
        </div>
      </div>
    ) : undefined;

  return (
    <div className={cn("relative mt-3 w-full", compact && "mt-1")}>
      {!isVoiceMentorMode && (voiceNotice === "ended" || voiceNotice === "unavailable") && (
        <div className="mb-3 flex items-start gap-3 rounded-mds-card border border-mds-border bg-mds-bg-subtle p-3 text-sm text-mds-text">
          <MicOff aria-hidden className="mt-0.5 size-5 shrink-0 text-mds-text-secondary" />
          <div role="status" className="min-w-0 flex-1">
            <p className="font-semibold">
              {voiceNotice === "ended" ? t("voiceLimits.ended") : t("voiceLimits.blocked")}
            </p>
            {!textReadOnly && (
              <p className="text-mds-text-secondary">{t("voiceLimits.continueHere")}</p>
            )}
            <VoiceAccessHelp />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-m-2 shrink-0"
            aria-label={t("common.button.close")}
            onClick={dismissVoiceNotice}
          >
            <X aria-hidden className="size-4" />
          </Button>
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (isVoiceMode) {
            void stopVoiceMode();
            return;
          }
          submitTextMessage();
        }}
      >
        <div
          className={cn(
            "flex w-full flex-col rounded-lg border border-[#E4E6EB] bg-[#F5F6F7] px-4 py-3",
            compact && "px-3 py-2",
          )}
        >
          <fieldset disabled={textReadOnly}>
            <LessonComposerCenterContent
              isVoiceMode={isVoiceMode}
              compact={compact}
              input={input}
              placeholder={t("studentCourseView.lesson.aiMentorLesson.sendMessage")}
              ariaLabel={t("studentCourseView.lesson.aiMentorLesson.messageLabel")}
              voiceLevel={voiceLevel}
              onInputChange={handleInputChange as (e: ChangeEvent<HTMLTextAreaElement>) => void}
              onSubmit={handleSubmit}
              textInputTestId={LEARNING_HANDLES.AI_MENTOR_MESSAGE_INPUT}
            />
          </fieldset>

          <div className={cn("mt-2 flex items-center justify-between gap-3", compact && "mt-1")}>
            <fieldset disabled={textReadOnly} className="flex items-center gap-2">
              <LessonComposerLeftControl
                isVoiceMode={isVoiceMode}
                onCloseVoiceMode={() => void cancelVoiceMode()}
                onToggleEmojiPicker={toggleEmojiPicker}
                closeVoiceModeLabel={t("studentCourseView.lesson.aiMentorLesson.closeVoiceMode")}
                addEmojiLabel={t("studentCourseView.lesson.aiMentorLesson.addEmoji")}
              />
            </fieldset>
            <span className="mr-auto inline-flex">
              <AiChatGuidance />
            </span>
            <LessonComposerRightControls
              isVoiceMode={isVoiceMode}
              isVoiceMentorMode={isVoiceMentorMode}
              isVoiceMentorStarting={isVoiceMentorStarting}
              canSubmit={!textReadOnly && Boolean(input.trim())}
              canUseVoiceMentor={canUseVoiceMentor}
              dictationDisabled={textReadOnly}
              onStartVoiceMode={() => void startVoiceMode()}
              onStopVoiceMode={() => void stopVoiceMode()}
              onStartVoiceMentor={() => {
                dismissedVoiceEntry.current = false;
                void startVoiceMentorMode();
              }}
              onStopVoiceMentor={() => void stopVoiceMentorMode()}
              onSubmit={submitTextMessage}
              sendLabel={t("studentCourseView.lesson.aiMentorLesson.send")}
              toggleVoiceInputLabel={t("studentCourseView.lesson.aiMentorLesson.toggleVoiceInput")}
              dictateVoiceInputLabel={t(
                "studentCourseView.lesson.aiMentorLesson.dictateVoiceInput",
              )}
              startVoiceMentorLabel={t("studentCourseView.lesson.aiMentorLesson.startVoiceMentor")}
              stopVoiceRecordingLabel={t(
                "studentCourseView.lesson.aiMentorLesson.stopVoiceRecording",
              )}
              primaryActionTestId={LEARNING_HANDLES.AI_MENTOR_MESSAGE_ACTION_BUTTON}
              micButtonTestId={LEARNING_HANDLES.AI_MENTOR_MIC_BUTTON}
            />
          </div>

          {showEmojiPicker && !isVoiceMode && (
            <div className="absolute bottom-16 left-0" ref={emojiRef}>
              <LessonEmojiPicker setInput={setInput} input={input} />
            </div>
          )}
        </div>
      </form>

      <VoiceMentorModeOverlay
        messages={messages}
        open={isVoiceMentorMode || (showVoiceEntry && canUseVoiceMentor)}
        state={voiceModeUI.voiceModeState}
        voiceLevel={voiceLevel}
        mentorVoiceLevel={mentorVoiceLevel}
        learnerTranscript={latestTranscript}
        response={latestResponse}
        mentorSpeech={mentorSpeechPresentation}
        mentorName={mentorName}
        mentorAvatarUrl={mentorAvatarUrl}
        hasTaskDescription={hasTaskDescription}
        taskDescription={taskDescription}
        onJudge={() => void judgeVoiceMentorLesson()}
        isJudgePending={isJudgePending || isVoiceJudgePending}
        canJudge={
          allowJudge &&
          (!voiceTarget.practiceSessionId ||
            (!isVoiceTurnPending && messages.some((message) => message.role === MESSAGE_ROLE.USER)))
        }
        isMicMuted={isVoiceMentorMuted}
        connectionState={
          showVoiceEntry && !isVoiceMentorMode
            ? VOICE_CONNECTION_STATE.RECOVERING
            : voiceMentorConnectionState
        }
        notice={
          showVoiceEntry && !isVoiceMentorMode && !isVoiceMentorStarting ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{t("aiMentorPractice.voiceEntryPrompt")}</span>
              <Button
                type="button"
                size="sm"
                data-testid={LEARNING_HANDLES.AI_MENTOR_VOICE_OVERLAY_START_BUTTON}
                onClick={() => void startVoiceMentorMode()}
              >
                {t("studentCourseView.lesson.aiMentorLesson.startVoiceMentor")}
              </Button>
            </div>
          ) : (
            closingNotice
          )
        }
        isRestarting={isVoiceMentorStarting}
        onMicMutedChange={(muted) => void setVoiceMentorMuted(muted)}
        onRestart={() => void restartVoiceMentorMode()}
        onExit={() => void closeVoiceOverlay()}
      />
    </div>
  );
};
