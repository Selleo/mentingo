type CourseHandoffAnchor = { threadId: string; messageId: string };

export function readCourseHandoffAnchor(
  params: URLSearchParams,
  sessionId: string,
): CourseHandoffAnchor | undefined {
  if (params.get("handoffSessionId") !== sessionId) return;
  const threadId = params.get("handoffThreadId");
  const messageId = params.get("handoffMessageId");
  if (threadId && messageId) return { threadId, messageId };
}

export function writeCourseHandoffAnchor(
  params: URLSearchParams,
  sessionId: string,
  anchor?: CourseHandoffAnchor,
) {
  if (!anchor?.threadId || !anchor.messageId) return;
  params.set("handoffSessionId", sessionId);
  params.set("handoffThreadId", anchor.threadId);
  params.set("handoffMessageId", anchor.messageId);
}
