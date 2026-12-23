/** Provides the default text-first entry point for an AI course generation request. */
import { VoiceLevelBars } from "@mentingo/voice";
import { ArrowUp, LoaderCircle, Mic, Square, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { AiChatGuidance } from "~/components/AiChatGuidance";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import { usePersonSelection } from "~/modules/AiPeople/personContext";
import { PersonField } from "~/modules/AiPeople/PersonField";
import { DICTATION_PHASES } from "~/modules/Voice/dictation.constants";
import { useTextDictation } from "~/modules/Voice/hooks/useTextDictation";

import { COURSE_AUTHORING_HANDLES } from "../../../../e2e/data/curriculum/handles";

const VOICE_PHASE = {
  LISTENING: "listening",
  TRANSCRIBING: "transcribing",
} as const;

type VoicePhase = (typeof VOICE_PHASE)[keyof typeof VOICE_PHASE];

const VoiceRecordingPanel = ({ phase, level }: { phase: VoicePhase; level: number }) => {
  const { t } = useTranslation();
  const shouldReduceMotion = useReducedMotionConfig();
  const transcribing = phase === VOICE_PHASE.TRANSCRIBING;
  return (
    <div
      className="relative flex min-h-8 w-full items-center justify-center py-1"
      data-testid="course-authoring-voice-panel"
      data-state={phase}
      aria-live="polite"
    >
      <motion.div
        animate={{ opacity: transcribing ? 0 : 1, scale: transcribing ? 0.92 : 1 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.25, ease: "easeOut" }}
      >
        <VoiceLevelBars voiceLevel={transcribing ? 0 : level} />
      </motion.div>
      <AnimatePresence>
        {transcribing && (
          <motion.span
            key="transcribing"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: shouldReduceMotion ? 0 : 0.2,
              delay: shouldReduceMotion ? 0 : 0.1,
            }}
            className="absolute inset-0 flex items-center justify-center gap-1.5 text-sm text-neutral-600"
          >
            <LoaderCircle
              className={cn("size-3.5 text-primary-600", !shouldReduceMotion && "animate-spin")}
              aria-hidden="true"
            />
            <span className="loading-text-shimmer">
              {t("courseAuthoring.composer.voiceTranscribing")}
            </span>
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
};

type Props = {
  compact?: boolean;
  copy?: { label: string; placeholders: string[]; send: string };
  testIds?: { input: string; submit: string };
  instruction: string;
  disabled?: boolean;
  isSubmitting?: boolean;
  sendBlocked?: boolean;
  attachmentAnswer?: boolean;
  hasActiveGeneration?: boolean;
  onStopGeneration?: () => void;
  showExamples?: boolean;
  onInstructionChange: (value: string) => void;
  onSubmit: () => void;
  onPasteFile?: (file: File) => void;
  tools?: ReactNode;
  reasoningControl?: ReactNode;
  attachments?: ReactNode;
};

/** Renders the instruction field, examples, and send affordance without owning request state. */
export const AuthoringComposer = ({
  instruction,
  compact = false,
  copy,
  testIds,
  disabled,
  isSubmitting,
  sendBlocked = false,
  attachmentAnswer = false,
  hasActiveGeneration = false,
  onStopGeneration,
  onInstructionChange,
  onSubmit,
  onPasteFile,
  tools,
  reasoningControl,
  attachments,
}: Props) => {
  const { t } = useTranslation();
  const inputId = useId();
  const shouldReduceMotion = useReducedMotionConfig();
  const canStopGeneration = Boolean(hasActiveGeneration && onStopGeneration);
  const people = usePersonSelection();
  const courseLayout = !copy && !compact;
  const showPlaceholder = !attachmentAnswer && (compact || courseLayout);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [isFocused, setIsFocused] = useState(false);
  const {
    phase,
    voiceLevel,
    isIdle,
    error: voiceError,
    isBusy,
    isRecording,
    showVoicePanel: isVoiceMode,
    start: startVoiceMode,
    stop: stopVoiceMode,
    cancel: cancelVoiceMode,
  } = useTextDictation({
    value: instruction,
    onChange: onInstructionChange,
    blocked: disabled || isSubmitting || hasActiveGeneration,
  });
  const voiceBusy = isBusy && !isRecording;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || isVoiceMode) return;
    // Match the previous composer: grow to four lines, then scroll longer instructions.
    textarea.style.height = "auto";
    const lineHeight = Number.parseFloat(window.getComputedStyle(textarea).lineHeight) || 24;
    const maxHeight = lineHeight * 4 + 8;
    textarea.style.height = `${Math.min(textarea.scrollHeight, maxHeight)}px`;
    textarea.style.overflowY = textarea.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [instruction, isVoiceMode]);
  const placeholders = copy?.placeholders ?? [t("courseAuthoring.composer.placeholder")];
  const currentPlaceholder = placeholders[placeholderIndex] ?? placeholders[0] ?? "";

  useEffect(() => {
    if (attachmentAnswer || instruction.trim().length > 0 || isFocused || placeholders.length < 2)
      return;
    const interval = window.setInterval(() => {
      setPlaceholderIndex((current) => (current + 1) % placeholders.length);
    }, 3200);
    return () => window.clearInterval(interval);
  }, [attachmentAnswer, instruction, isFocused, placeholders.length]);

  const showReasoningControl = Boolean(reasoningControl) && !isVoiceMode;
  const [bindingPerson, setBindingPerson] = useState(false);
  const canSend =
    !bindingPerson &&
    !disabled &&
    !isSubmitting &&
    !sendBlocked &&
    !isVoiceMode &&
    !voiceBusy &&
    !hasActiveGeneration &&
    (attachmentAnswer || instruction.trim().length > 0);
  const submit = () => {
    if (canSend && isIdle()) onSubmit();
  };
  const primaryAction = match({ isVoiceMode, canStopGeneration })
    .with({ isVoiceMode: true }, () => ({
      onClick: () => void stopVoiceMode(),
      label: t("studentCourseView.lesson.aiMentorLesson.stopVoiceRecording"),
    }))
    .with({ canStopGeneration: true }, () => ({
      onClick: () => onStopGeneration?.(),
      label: t("courseAuthoring.conversation.stop"),
    }))
    .otherwise(() => ({
      onClick: submit,
      label: copy?.send ?? t("courseAuthoring.composer.send"),
    }));
  const voicePhase = isRecording ? VOICE_PHASE.LISTENING : VOICE_PHASE.TRANSCRIBING;
  const modeTransition = {
    initial: shouldReduceMotion ? false : { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    exit: shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 },
    transition: { duration: shouldReduceMotion ? 0 : 0.18, ease: "easeOut" },
  } as const;

  const toolAction = isVoiceMode ? (
    <div className="size-8">
      <Button
        type="button"
        variant="ghost"
        className="size-8 rounded-lg p-0 text-neutral-700"
        disabled={phase === DICTATION_PHASES.CANCELLING}
        onClick={() => void cancelVoiceMode()}
        aria-label={t("studentCourseView.lesson.aiMentorLesson.closeVoiceMode")}
      >
        <X className="size-4" />
      </Button>
    </div>
  ) : (
    <div className="size-8">{tools}</div>
  );

  return (
    <>
      <form
        className={cn(
          "rounded-2xl border border-neutral-200 bg-white px-3 py-3 shadow-md",
          courseLayout &&
            "border-mds-border p-mds-12 shadow-sm transition-colors focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-100",
          compact && "mt-1 rounded-xl border-0 bg-neutral-50 px-1.5 py-1 shadow-none",
        )}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label htmlFor={`authoring-instruction-${inputId}`} className="sr-only">
          {copy?.label ?? t("courseAuthoring.composer.label")}
        </label>
        {attachments}
        <div
          className={cn(
            "grid items-end gap-2",
            courseLayout
              ? "grid-cols-[2rem_minmax(0,1fr)_2rem_2rem]"
              : "grid-cols-[2rem_minmax(0,1fr)_auto_2rem_2rem]",
          )}
        >
          {!courseLayout && toolAction}
          <div
            className={cn(
              "relative min-h-0 min-w-0",
              courseLayout && "col-span-full row-start-1 px-1",
              !courseLayout && !isVoiceMode && "pl-2",
            )}
          >
            <motion.div
              className={cn("relative min-h-8", isVoiceMode && "pointer-events-none")}
              aria-hidden={isVoiceMode || undefined}
              initial={false}
              animate={isVoiceMode ? modeTransition.exit : modeTransition.animate}
              transition={modeTransition.transition}
            >
              <PersonField
                ref={textareaRef}
                data-testid={testIds?.input ?? COURSE_AUTHORING_HANDLES.BRIEF_INPUT}
                id={`authoring-instruction-${inputId}`}
                value={instruction}
                disabled={disabled || isSubmitting || voiceBusy}
                tabIndex={isVoiceMode ? -1 : undefined}
                maxLength={20_000}
                rows={1}
                placeholder={showPlaceholder ? currentPlaceholder : ""}
                className="relative z-10 min-h-8 resize-none border-0 bg-transparent px-0 py-1 text-sm leading-6 shadow-none focus-visible:ring-0"
                onPendingChange={setBindingPerson}
                onValueChange={onInstructionChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                onPaste={(event) => {
                  const file = event.clipboardData.files[0];
                  if (!file || !onPasteFile) return;
                  event.preventDefault();
                  onPasteFile(file);
                }}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing &&
                    canSend
                  ) {
                    event.preventDefault();
                    submit();
                  }
                }}
              />
              {!compact &&
                copy &&
                !attachmentAnswer &&
                !instruction.trim() &&
                !(isFocused && people?.available) && (
                  <div className="pointer-events-none absolute inset-0 overflow-hidden py-1">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={currentPlaceholder}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: shouldReduceMotion ? 0 : 0.2 }}
                        className="block w-full overflow-hidden whitespace-pre-wrap break-words text-sm leading-6 text-neutral-800"
                      >
                        {shouldReduceMotion
                          ? currentPlaceholder
                          : currentPlaceholder.split("").map((char, index) => (
                              <motion.span
                                key={`${char}-${index}`}
                                initial={{ opacity: 0, x: -2 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ duration: 0.16, delay: index * 0.018 }}
                              >
                                {char}
                              </motion.span>
                            ))}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                )}
            </motion.div>
            <AnimatePresence initial={false}>
              {isVoiceMode && (
                <motion.div
                  key="voice"
                  className="absolute inset-0 flex items-center justify-center"
                  initial={modeTransition.initial}
                  animate={modeTransition.animate}
                  exit={modeTransition.exit}
                  transition={modeTransition.transition}
                >
                  <VoiceRecordingPanel phase={voicePhase} level={voiceLevel} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {courseLayout && toolAction}
          <motion.div
            className={cn("overflow-hidden", courseLayout && "max-w-full justify-self-start")}
            initial={false}
            animate={
              showReasoningControl
                ? { width: "auto", opacity: 1, visibility: "visible" }
                : { width: 0, opacity: 0, transitionEnd: { visibility: "hidden" } }
            }
            transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: "easeOut" }}
            aria-hidden={!showReasoningControl || undefined}
          >
            {reasoningControl}
          </motion.div>
          <div className="size-8">
            {!isVoiceMode && (
              <Button
                type="button"
                variant="ghost"
                className="size-8 rounded-lg p-0 text-neutral-700 hover:bg-primary-50 hover:text-primary-700"
                disabled={disabled || isSubmitting || hasActiveGeneration || voiceBusy}
                onClick={() => void startVoiceMode()}
                aria-label={t("studentCourseView.lesson.aiMentorLesson.toggleVoiceInput")}
              >
                <Mic className="size-4" />
              </Button>
            )}
          </div>
          <Button
            data-testid={testIds?.submit ?? COURSE_AUTHORING_HANDLES.BRIEF_SUBMIT_BUTTON}
            type="button"
            size="icon"
            variant="default"
            className="size-8 shrink-0 rounded-lg"
            disabled={
              disabled ||
              (!canStopGeneration && isSubmitting) ||
              (!canStopGeneration && sendBlocked) ||
              voiceBusy ||
              (!isVoiceMode &&
                !hasActiveGeneration &&
                !attachmentAnswer &&
                instruction.trim().length === 0)
            }
            onClick={primaryAction.onClick}
            aria-label={primaryAction.label}
            title={
              !isVoiceMode && hasActiveGeneration && onStopGeneration
                ? t("courseAuthoring.conversation.stop")
                : undefined
            }
          >
            {isVoiceMode || canStopGeneration ? (
              <Square className="size-3.5 fill-current" />
            ) : (
              <ArrowUp className="size-4" />
            )}
          </Button>
        </div>
        {voiceError && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {t("courseAuthoring.composer.voiceUnavailable")}
          </p>
        )}
      </form>
      <AiChatGuidance inline productAnalytics />
    </>
  );
};
