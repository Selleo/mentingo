import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { VoiceTimeRequest } from "./VoiceTimeRequest";

const mutate = vi.fn();
vi.mock("~/api/mutations/useRequestVoiceTime", () => ({
  useRequestVoiceTime: () => ({ mutate, reset: vi.fn() }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));

it("requests whole hours for the shared pool only", async () => {
  const user = userEvent.setup();
  render(<VoiceTimeRequest period="2026-12" />);
  await user.click(screen.getByRole("button", { name: "voiceLimits.request.title" }));
  const send = screen.getByRole("button", { name: "voiceLimits.request.send" });
  expect(send).toBeDisabled();
  await user.type(screen.getByLabelText("voiceLimits.request.pool"), "5");
  expect(send).toBeEnabled();
  expect(screen.getAllByRole("spinbutton")).toHaveLength(1);
  await user.click(send);
  expect(mutate).toHaveBeenCalledWith({ period: "2026-12", poolHours: 5 }, expect.anything());
});

it("submits a trimmed optional customer note with the requested hours", async () => {
  const user = userEvent.setup();
  render(<VoiceTimeRequest period="trial" />);
  await user.click(screen.getByRole("button", { name: "voiceLimits.request.title" }));
  await user.type(screen.getByRole("spinbutton"), "2");
  const notes = screen.getByRole("textbox", { name: "voiceLimits.request.notes" });
  expect(notes).toHaveAttribute("maxlength", "500");
  await user.type(notes, "  Workshop next week  ");
  await user.click(screen.getByRole("button", { name: "voiceLimits.request.send" }));
  expect(mutate).toHaveBeenLastCalledWith(
    { period: "trial", poolHours: 2, customerNote: "Workshop next week" },
    expect.anything(),
  );
});

it("shows a pending request instead of a duplicate action", () => {
  render(
    <VoiceTimeRequest
      period="trial"
      pending={{ period: "trial", poolHours: 0, personMinutes: 30 }}
    />,
  );
  expect(screen.getByRole("status")).toHaveTextContent("+30");
  expect(screen.queryByRole("button")).toBeNull();
});
