import { type Static, Type } from "@sinclair/typebox";

export const markLessonAsCompletedResponseSchema = Type.Object({ message: Type.String() });

export type MarkLessonAsCompletedResponse = Static<typeof markLessonAsCompletedResponseSchema>;
