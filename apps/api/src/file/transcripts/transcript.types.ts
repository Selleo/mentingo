import type { resources } from "src/storage/schema";
export type VideoResource = Pick<
  typeof resources.$inferSelect,
  "id" | "tenantId" | "reference" | "contentType" | "uploadedBy" | "metadata" | "videoTranscript"
>;
export type TranscriptJob = {
  tenantId: string;
  resourceId: string;
  revision: string;
  translationId?: string;
};

export type TranslatedCue = { id: number; pl: string | null; en: string | null };
