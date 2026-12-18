import { PERMISSIONS } from "@repo/shared";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useLumaConfigured } from "~/api/queries/useLumaConfigured";
import { TooltipProvider } from "~/components/ui/tooltip";
import { useVoiceMentor } from "~/modules/Voice/hooks/useVoiceMentor";
import i18next from "~/utils/mocks/i18next.mock";
import { renderWith } from "~/utils/testUtils";

import { LEARNING_HANDLES } from "../../../../../../e2e/data/learning/handles";

import { LessonForm } from "./LessonForm";

vi.mock("~/api/queries/useLumaConfigured", () => ({ useLumaConfigured: vi.fn() }));
const access = vi.hoisted(() => ({ canManageSettings: false }));
vi.mock("~/api/queries", () => ({
  useCurrentUserSuspense: () => ({
    data: {
      firstName: "Preview",
      lastName: "Author",
      permissions: access.canManageSettings ? [PERMISSIONS.SETTINGS_MANAGE] : [],
    },
  }),
}));
vi.mock("~/modules/Voice/hooks/useVoiceMentor", () => ({ useVoiceMentor: vi.fn() }));
vi.mock("~/modules/Voice/hooks/useTranscription", () => ({
  useTranscription: () => ({
    startRecording: vi.fn(),
    stopRecording: vi.fn(),
    cancelTranscription: vi.fn(),
  }),
}));
vi.mock("./LessonEmojiPicker", () => ({ LessonEmojiPicker: () => null }));

const voice = {
  voiceNotice: null,
  dismissVoiceNotice: vi.fn(),
  isRecording: false,
  isStarting: false,
  isMuted: false,
  connectionState: "connected" as const,
  recoveryErrorCode: null,
  startVoiceMentor: vi.fn().mockResolvedValue(true),
  stopVoiceMentor: vi.fn().mockResolvedValue(true),
  restartVoiceMentor: vi.fn().mockResolvedValue(true),
  cancelVoiceMentor: vi.fn().mockResolvedValue(true),
  triggerWelcomeMessage: vi.fn().mockResolvedValue(true),
  setVoiceMentorMuted: vi.fn(),
  mentorSpeechPresentation: null,
};
const props = {
  voiceTarget: { lessonId: "lesson-1", preview: true },
  mentorName: "Ada",
  handleSubmit: vi.fn(),
  input: "",
  handleInputChange: vi.fn(),
  setInput: vi.fn(),
  messages: [],
  hasTaskDescription: false,
  taskDescription: "",
  onJudge: vi.fn().mockResolvedValue(undefined),
  isJudgePending: false,
  allowVoiceMentor: true,
  allowJudge: false,
  textReadOnly: true,
};
const renderForm = () =>
  renderWith().render(
    <TooltipProvider>
      <LessonForm {...props} />
    </TooltipProvider>,
  );

beforeEach(async () => {
  await i18next.changeLanguage("en");
  vi.clearAllMocks();
  access.canManageSettings = false;
  voice.isRecording = false;
  vi.mocked(useVoiceMentor).mockReturnValue(voice);
  vi.mocked(useLumaConfigured).mockReturnValue({ data: { voiceMentorEnabled: true } } as ReturnType<
    typeof useLumaConfigured
  >);
});

describe("preview voice composer", () => {
  it("keeps the time limit visible in voice mode during wrap-up", async () => {
    vi.mocked(useVoiceMentor).mockReturnValue({
      ...voice,
      isRecording: true,
      voiceNotice: "grace",
    });
    renderForm();
    await waitFor(() => expect(screen.getByText("Voice time limit reached")).toBeVisible());
    expect(screen.queryByText(/continue in this chat/i)).not.toBeInTheDocument();
  });

  it("explains the cutoff beside the editable draft and lets the learner dismiss it", () => {
    vi.mocked(useVoiceMentor).mockReturnValue({ ...voice, voiceNotice: "ended" });
    renderWith().render(
      <TooltipProvider>
        <LessonForm {...props} textReadOnly={false} input="My draft" />
      </TooltipProvider>,
    );
    expect(screen.getByText(/Voice ended because/)).toBeVisible();
    expect(screen.getByText(/Ask your administrator/)).toBeVisible();
    expect(screen.queryByRole("link", { name: "View voice usage" })).toBeNull();
    expect(screen.getByText(/Type your next message/)).toBeVisible();
    const draft = screen.getByDisplayValue("My draft");
    expect(draft).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(voice.dismissVoiceNotice).toHaveBeenCalledOnce();
    expect(props.handleSubmit).not.toHaveBeenCalled();
    expect(draft).toHaveValue("My draft");
  });

  it("does not promise text or claim a time limit in a blocked read-only preview", () => {
    vi.mocked(useVoiceMentor).mockReturnValue({ ...voice, voiceNotice: "unavailable" });
    renderForm();
    expect(screen.getByText("Voice is currently unavailable.")).toBeVisible();
    expect(screen.queryByText(/Type your next message/)).not.toBeInTheDocument();
  });

  it("opens usage settings separately for settings administrators", () => {
    access.canManageSettings = true;
    vi.mocked(useVoiceMentor).mockReturnValue({ ...voice, voiceNotice: "unavailable" });
    renderForm();
    const link = screen.getByRole("link", { name: "View voice usage" });
    expect(link).toHaveAttribute("href", "/settings?tab=organization#voice-usage");
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.queryByText(/Ask your administrator/)).toBeNull();
  });

  it("starts voice with the preview target through the real action button", async () => {
    renderForm();
    const action = screen.getByTestId(LEARNING_HANDLES.AI_MENTOR_MESSAGE_ACTION_BUTTON);
    expect(action).toHaveAttribute("data-mode", "voice");
    expect(action).toBeEnabled();
    expect(screen.getByTestId(LEARNING_HANDLES.AI_MENTOR_MESSAGE_INPUT)).toBeDisabled();
    expect(screen.getByTestId(LEARNING_HANDLES.AI_MENTOR_MIC_BUTTON)).toBeDisabled();
    fireEvent.click(action);
    await waitFor(() => expect(voice.startVoiceMentor).toHaveBeenCalledOnce());
    expect(vi.mocked(useVoiceMentor).mock.lastCall?.[0].voiceTarget).toEqual(props.voiceTarget);
    expect(props.onJudge).not.toHaveBeenCalled();
  });

  it("disables grading in the real voice overlay during preview", async () => {
    voice.isRecording = true;
    renderForm();
    const check = screen.getByTestId(LEARNING_HANDLES.AI_MENTOR_VOICE_OVERLAY_CHECK_BUTTON);
    expect(check).toBeDisabled();
    expect(
      screen.getByTestId(LEARNING_HANDLES.AI_MENTOR_VOICE_OVERLAY_MOBILE_CHECK_BUTTON),
    ).toBeDisabled();
    fireEvent.click(check);
    expect(props.onJudge).not.toHaveBeenCalled();
    expect(voice.cancelVoiceMentor).not.toHaveBeenCalled();
  });

  it("does not offer voice when the provider is unavailable", () => {
    vi.mocked(useLumaConfigured).mockReturnValue({
      data: { voiceMentorEnabled: false },
    } as ReturnType<typeof useLumaConfigured>);
    renderForm();
    expect(
      screen.getByTestId(LEARNING_HANDLES.AI_MENTOR_MESSAGE_ACTION_BUTTON),
    ).not.toHaveAttribute("data-mode", "voice");
  });
});

describe("message input", () => {
  it("names the message field without adding a visible label", () => {
    const label = i18next.t("studentCourseView.lesson.aiMentorLesson.messageLabel");

    renderForm();
    expect(screen.getByRole("textbox", { name: label })).toBe(
      screen.getByTestId(LEARNING_HANDLES.AI_MENTOR_MESSAGE_INPUT),
    );
    expect(screen.queryByText(label)).not.toBeInTheDocument();
  });

  it("sends once on Enter and not on Shift+Enter", () => {
    renderWith().render(
      <TooltipProvider>
        <LessonForm {...props} textReadOnly={false} input="Hello" />
      </TooltipProvider>,
    );
    const textbox = screen.getByTestId(LEARNING_HANDLES.AI_MENTOR_MESSAGE_INPUT);

    fireEvent.keyDown(textbox, { key: "Enter", shiftKey: true });
    expect(props.handleSubmit).not.toHaveBeenCalled();

    fireEvent.keyDown(textbox, { key: "Enter" });
    expect(props.handleSubmit).toHaveBeenCalledOnce();
  });
});
