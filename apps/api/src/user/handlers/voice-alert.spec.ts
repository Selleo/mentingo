import { SUPPORTED_LANGUAGES } from "@repo/shared";

import { voiceAlert } from "./voice-alert";

import type { Threshold } from "src/events/tenant/voice.event";

const alert: Threshold = {
  eventId: "4e29e5f4-ea95-45ae-83a9-f1f9c154c950",
  feature: "voice_mentor",
  type: "entitlement.threshold_reached",
  threshold: 80,
  occurredAt: "2026-12-31T23:15:00Z",
  usedSeconds: 28800,
  totalSeconds: 36000,
};

describe("Voice Mentor customer alerts", () => {
  it("uses the Warsaw event month even across a year boundary", () => {
    const result = voiceAlert(alert, "en");
    expect(result.content).toContain("February 1, 2027");
    expect(result.content).toContain("Remaining 2 hr");
    expect(result.usage_percent).toBe(80);
  });
  it("never promises a renewal for a trial or shows negative remaining time", () => {
    const result = voiceAlert({ ...alert, threshold: 100, usedSeconds: 36001, trial: true }, "en");
    expect(result.content).toContain("Remaining 0 sec");
    expect(result.content).toContain("trial");
    expect(result.content).not.toContain("renews");
    expect(result.usage_percent).toBe(100);
  });
  it.each(Object.values(SUPPORTED_LANGUAGES))("localizes the CTA and summary in %s", (language) => {
    const result = voiceAlert(alert, language);
    expect(result.button_label).toBeTruthy();
    expect(result.content).toContain("2027");
    expect(result.title).toContain("80");
  });
});
