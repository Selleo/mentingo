import type { SaveVideoTranscriptBody } from "~/api/generated-api";

export type Captions = SaveVideoTranscriptBody["track"];
export type VideoAsset = { id: string; scope: "lesson" | "articles" | "news" };
