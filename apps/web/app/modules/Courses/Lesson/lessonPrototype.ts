// Only the simulated AI suggestions are opt-in during local development.
export const lessonPrototypeEnabled =
  import.meta.env.DEV && import.meta.env.VITE_LESSON_PROTOTYPE === "true";
