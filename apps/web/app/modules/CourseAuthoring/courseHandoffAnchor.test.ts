import { describe, expect, it } from "vitest";

import { readCourseHandoffAnchor, writeCourseHandoffAnchor } from "./courseHandoffAnchor";

describe("course handoff link", () => {
  it("restores just the originating assistant anchor for the matching authoring session on reload", () => {
    const params = new URLSearchParams("sessionId=draft&language=en");
    writeCourseHandoffAnchor(params, "draft", { threadId: "thread", messageId: "offered-message" });
    expect(readCourseHandoffAnchor(new URLSearchParams(params.toString()), "draft")).toEqual({
      threadId: "thread",
      messageId: "offered-message",
    });
    expect(readCourseHandoffAnchor(params, "different-session")).toBeUndefined();
  });
  it("does not construct history for a direct course or a partial link", () => {
    const params = new URLSearchParams();
    writeCourseHandoffAnchor(params, "draft");
    expect(params.toString()).toBe("");
    expect(
      readCourseHandoffAnchor(
        new URLSearchParams("handoffSessionId=draft&handoffThreadId=t"),
        "draft",
      ),
    ).toBeUndefined();
  });
});
