import {
  ChevronLeft,
  ChevronRight,
  Feather,
  Loader2,
  Maximize2,
  Minimize2,
  Sparkles,
  SpellCheck,
  WandSparkles,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { match } from "ts-pattern";

import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { cn } from "~/lib/utils";
import { AssistantComposer } from "~/modules/Assistant/components/AssistantComposer";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

// UI mock of "Edit with AI" for one lesson text block: each quick action or typed request makes a
// new version of the text from the version on screen. The dialog shows the current text and one
// version at a time, with a switch between versions; the version on screen can replace the block
// or go below it as a new block. Nothing is sent to AI yet: `mockRewrite` stands in for it.

export const LESSON_BLOCK_AI_DIALOG_TEST_ID = "lesson-block-ai-dialog";

const QUICK_ACTIONS = ["improve", "shorten", "expand", "simplify", "fixGrammar"] as const;

type QuickAction = (typeof QUICK_ACTIONS)[number];

const QUICK_ACTION_ICONS = {
  improve: WandSparkles,
  shorten: Minimize2,
  expand: Maximize2,
  simplify: Feather,
  fixGrammar: SpellCheck,
} satisfies Record<QuickAction, LucideIcon>;

type AiRequest = { action: QuickAction } | { instruction: string };

type TextVersion = {
  id: number;
  request: AiRequest;
  /** The rewritten text, or null while AI is still writing it. */
  text: string | null;
};

// How long the mock pretends AI is writing (ms).
const MOCK_WRITING_TIME = 900;

const splitSentences = (text: string) =>
  text
    .match(/[^.!?]+[.!?]*/g)
    ?.map((sentence) => sentence.trim())
    .filter(Boolean) ?? [text];

/** Stand-in for AI: a quick, visible change so the flow can be tried. */
const mockRewrite = (text: string, request: AiRequest): string => {
  const sentences = splitSentences(text);
  const tidy = sentences.join(" ").replace(/\s+/g, " ");

  if ("instruction" in request) return tidy;

  return match(request.action)
    .with("shorten", () =>
      sentences.slice(0, Math.max(1, Math.ceil(sentences.length / 2))).join(" "),
    )
    .with("expand", () => `${tidy} ${sentences[0]}`)
    .with("simplify", () =>
      sentences.map((sentence) => sentence.split(",")[0].replace(/[.!?]*$/, ".")).join(" "),
    )
    .with("improve", "fixGrammar", () => tidy)
    .exhaustive();
};

type LessonBlockAiDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  blockText: string;
  onReplace: (text: string) => void;
  onInsertBelow: (text: string) => void;
};

export function LessonBlockAiDialog({
  open,
  onOpenChange,
  blockText,
  onReplace,
  onInsertBelow,
}: LessonBlockAiDialogProps) {
  const { t } = useTranslation();
  const [versions, setVersions] = useState<TextVersion[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [instruction, setInstruction] = useState("");
  const timersRef = useRef<number[]>([]);

  const selectedVersion = versions.at(selectedIndex) ?? null;
  const isWriting = versions.some((version) => version.text === null);
  const selectedText = selectedVersion?.text ?? null;

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const reset = () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
    setVersions([]);
    setSelectedIndex(0);
    setInstruction("");
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) reset();
    onOpenChange(nextOpen);
  };

  // A new version starts from the one on screen (or the block's text) and is shown at once.
  const sendRequest = (request: AiRequest) => {
    if (isWriting) return;

    const sourceText = selectedText ?? blockText;
    const versionId = versions.length;
    setVersions((current) => [...current, { id: versionId, request, text: null }]);
    setSelectedIndex(versionId);
    setInstruction("");

    const timer = window.setTimeout(() => {
      setVersions((current) =>
        current.map((version) =>
          version.id === versionId
            ? { ...version, text: mockRewrite(sourceText, request) }
            : version,
        ),
      );
    }, MOCK_WRITING_TIME);
    timersRef.current.push(timer);
  };

  const sendInstruction = () => {
    const trimmed = instruction.trim();
    if (trimmed) sendRequest({ instruction: trimmed });
  };

  // Stop drops the version AI is still writing and goes back to the last finished one.
  const cancelWriting = () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
    const finished = versions.filter((version) => version.text !== null);
    setVersions(finished);
    setSelectedIndex(Math.max(0, finished.length - 1));
  };

  const applyVersion = (apply: (text: string) => void) => {
    if (selectedText === null) return;
    apply(selectedText);
    handleOpenChange(false);
  };

  const canApply = selectedText !== null && !isWriting;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        data-testid={LESSON_BLOCK_AI_DIALOG_TEST_ID}
        className="flex max-h-[90vh] max-w-xl flex-col"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-mds-8">
            <Sparkles aria-hidden="true" className="size-5 text-primary-700" />
            {t("studentLessonView.editMode.aiDialog.title")}
          </DialogTitle>
          <DialogDescription>
            {t("studentLessonView.editMode.aiDialog.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-mds-8 flex min-h-0 flex-1 flex-col gap-mds-16 overflow-y-auto px-mds-8">
          <TextCard label={t("studentLessonView.editMode.aiDialog.currentText")} isCurrent>
            {blockText}
          </TextCard>

          {selectedVersion && (
            <figure aria-live="polite" className="flex flex-col gap-mds-4">
              <figcaption className="flex items-center justify-between gap-mds-8">
                {/* "Version 2 of 3 · Shorten": what made it, a quick action or "Your suggestion". */}
                <span className={cn(TEXT_CARD_LABEL_CLASS_NAME, "min-w-0 truncate")}>
                  {t("studentLessonView.editMode.aiDialog.versionOf", {
                    number: selectedIndex + 1,
                    count: versions.length,
                  })}
                  {" · "}
                  <span className="text-mds-text-secondary">
                    {"action" in selectedVersion.request
                      ? t(
                          `studentLessonView.editMode.aiDialog.actions.${selectedVersion.request.action}`,
                        )
                      : t("studentLessonView.editMode.aiDialog.yourSuggestion")}
                  </span>
                </span>
                {versions.length > 1 && (
                  <span className="flex items-center gap-mds-4">
                    <VersionSwitchButton
                      label={t("studentLessonView.editMode.aiDialog.previousVersion")}
                      disabled={selectedIndex === 0}
                      onClick={() => setSelectedIndex((index) => index - 1)}
                    >
                      <ChevronLeft aria-hidden="true" className="size-4" />
                    </VersionSwitchButton>
                    <VersionSwitchButton
                      label={t("studentLessonView.editMode.aiDialog.nextVersion")}
                      disabled={selectedIndex === versions.length - 1}
                      onClick={() => setSelectedIndex((index) => index + 1)}
                    >
                      <ChevronRight aria-hidden="true" className="size-4" />
                    </VersionSwitchButton>
                  </span>
                )}
              </figcaption>
              {selectedVersion.text === null ? (
                <p className="flex items-center gap-mds-8 rounded-mds-field border border-primary-200 bg-primary-50 px-mds-16 py-mds-12 text-mds-body-sm text-mds-text-muted">
                  <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  {t("studentLessonView.editMode.aiDialog.writing")}
                </p>
              ) : (
                <blockquote
                  className={cn(TEXT_CARD_CLASS_NAME, "border-primary-200 bg-primary-50")}
                >
                  {selectedVersion.text}
                </blockquote>
              )}
            </figure>
          )}
        </div>

        <div className="flex flex-col gap-mds-12">
          <div className="flex flex-wrap gap-mds-8">
            {QUICK_ACTIONS.map((action) => {
              const ActionIcon = QUICK_ACTION_ICONS[action];
              return (
                <button
                  key={action}
                  type="button"
                  disabled={isWriting}
                  onClick={() => sendRequest({ action })}
                  className="flex items-center gap-mds-8 rounded-full border border-mds-border px-mds-12 py-mds-4 text-mds-body-sm font-semibold text-mds-text-secondary transition-colors hover:border-primary-300 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] disabled:pointer-events-none disabled:opacity-50"
                >
                  <ActionIcon aria-hidden="true" className="size-4 shrink-0" />
                  {t(`studentLessonView.editMode.aiDialog.actions.${action}`)}
                </button>
              );
            })}
          </div>

          {/* The AI assistant's composer: Enter sends, Shift+Enter adds a line, the mic dictates. */}
          <AssistantComposer
            embedded
            value={instruction}
            onChange={setInstruction}
            onSend={sendInstruction}
            onCancel={cancelWriting}
            running={isWriting}
            submitting={false}
            cancelling={false}
            placeholder={t("studentLessonView.editMode.aiDialog.instructionPlaceholder")}
          />
        </div>

        <DialogFooter className="gap-mds-8 sm:gap-mds-8">
          <Button
            variant="outline"
            disabled={!canApply}
            onClick={() => applyVersion(onInsertBelow)}
          >
            {t("studentLessonView.editMode.aiDialog.insertBelow")}
          </Button>
          <Button disabled={!canApply} onClick={() => applyVersion(onReplace)}>
            {t("studentLessonView.editMode.aiDialog.replace")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Same type as the section headings in the side navigation.
const TEXT_CARD_LABEL_CLASS_NAME =
  "font-mds-display text-mds-button-sm font-semibold uppercase tracking-[var(--mds-text-label-tracking)] text-mds-text-muted";

const TEXT_CARD_CLASS_NAME =
  "rounded-mds-field border px-mds-16 py-mds-12 text-mds-body-sm text-mds-text";

type TextCardProps = {
  label: string;
  /** The block's current text is neutral; versions from AI use the accent. */
  isCurrent?: boolean;
  children: string;
};

const TextCard = ({ label, isCurrent = false, children }: TextCardProps) => (
  <figure className="flex flex-col gap-mds-4">
    <figcaption className={TEXT_CARD_LABEL_CLASS_NAME}>{label}</figcaption>
    <blockquote
      className={cn(
        TEXT_CARD_CLASS_NAME,
        isCurrent && "border-mds-border bg-mds-bg-subtle",
        !isCurrent && "border-primary-200 bg-primary-50",
      )}
    >
      {children}
    </blockquote>
  </figure>
);

type VersionSwitchButtonProps = {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
};

const VersionSwitchButton = ({ label, disabled, onClick, children }: VersionSwitchButtonProps) => (
  <button
    type="button"
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className="grid size-7 place-items-center rounded-full border border-mds-border text-mds-text-secondary transition-colors hover:border-primary-300 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--mds-color-focus-outline)] disabled:pointer-events-none disabled:opacity-40"
  >
    {children}
  </button>
);
