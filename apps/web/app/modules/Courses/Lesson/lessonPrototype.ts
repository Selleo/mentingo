// The prototype includes generated placeholder media, local-only quizzes and
// simulated AI responses. Never expose them in a production build.
export const lessonPrototypeEnabled =
  import.meta.env.DEV && import.meta.env.VITE_LESSON_PROTOTYPE === "true";
