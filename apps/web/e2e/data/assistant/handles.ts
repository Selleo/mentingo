export const ASSISTANT_HANDLES = {
  PAGE: "assistant-page",
  NEW_THREAD: "assistant-new-thread",
  THREAD: "assistant-thread",
  COMPOSER: "assistant-composer",
  SEND: "assistant-send",
  CANCEL: "assistant-cancel",
  MESSAGE: "assistant-message",
  SOURCE: "assistant-source",
  HISTORY: "assistant-history",
  viewOption: (view: string) => `assistant-view-${view}`,
} as const;
