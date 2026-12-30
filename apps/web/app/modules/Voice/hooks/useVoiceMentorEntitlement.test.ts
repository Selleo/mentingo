import { VOICE_SOCKET_EVENT } from "@repo/shared";
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { useVoiceMentor } from "./useVoiceMentor";

const mocks = vi.hoisted(() => ({
  on: vi.fn(),
  off: vi.fn(),
  toast: vi.fn(),
  cancel: vi.fn().mockResolvedValue(undefined),
  reset: vi.fn(),
  start: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("~/api/socket", () => ({
  acquireSocket: () => ({ on: mocks.on, off: mocks.off, connect: vi.fn() }),
  releaseSocket: vi.fn(),
}));
vi.mock("~/components/ui/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("../audio-stream", () => ({
  RealtimePCMStreamerWorklet: class {
    start = mocks.start;
    cancel = mocks.cancel;
  },
}));
vi.mock("@mentingo/voice/core", () => ({
  RealtimePCMPlayer: class {
    start = vi.fn();
    reset = mocks.reset;
    setOnIdle = vi.fn();
    destroy = vi.fn().mockResolvedValue(undefined);
  },
}));

it("warns without stopping speech, then releases capture and preserves the text draft on cutoff", async () => {
  const onVoiceBlocked = vi.fn(),
    setInput = vi.fn();
  const { result, unmount } = renderHook(() =>
    useVoiceMentor({
      voiceTarget: { lessonId: "lesson" },
      onVoiceBlocked,
      setInput,
      onLevelChange: vi.fn(),
    }),
  );
  const listener = mocks.on.mock.calls.find(
    ([event]) => event === VOICE_SOCKET_EVENT.ENTITLEMENT,
  )?.[1];
  await act(async () => {
    await result.current.startVoiceMentor();
  });
  for (const state of ["warning", "grace"]) {
    act(() => listener({ state }));
    expect(result.current.isRecording).toBe(true);
    expect(result.current.voiceNotice).toBe(state === "grace" ? "grace" : null);
    expect(mocks.toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ description: "voiceLimits.warning" }),
    );
  }
  await act(async () => {
    listener({ state: "blocked" });
  });
  expect(result.current.isRecording).toBe(false);
  expect(mocks.cancel).toHaveBeenCalledOnce();
  expect(mocks.reset).toHaveBeenCalledOnce();
  expect(result.current.voiceNotice).toBe("ended");
  act(() => listener({ state: "blocked" }));
  expect(result.current.voiceNotice).toBe("ended");
  expect(onVoiceBlocked).toHaveBeenCalledOnce();
  act(() => result.current.dismissVoiceNotice());
  expect(result.current.voiceNotice).toBeNull();
  await act(async () => {
    await result.current.startVoiceMentor();
  });
  act(() => listener({ state: "grace" }));
  act(() => listener({ state: "active" }));
  expect(result.current.voiceNotice).toBeNull();
  await act(async () => {
    listener({ state: "blocked" });
  });
  expect(result.current.voiceNotice).toBe("unavailable");
  expect(mocks.toast).toHaveBeenCalledTimes(1);
  await act(async () => {
    await result.current.startVoiceMentor();
  });
  expect(result.current.voiceNotice).toBeNull();
  expect(setInput).not.toHaveBeenCalled();
  unmount();
  expect(mocks.off).toHaveBeenCalledWith(VOICE_SOCKET_EVENT.ENTITLEMENT, listener);
});
