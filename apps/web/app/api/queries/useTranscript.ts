import { useQuery } from "@tanstack/react-query";

import { ApiClient } from "~/api/api-client";

import type { VideoAsset } from "~/components/VideoPlayer/transcripts/captions.types";

export const transcriptQueryKey = (videoId?: string) => ["video-transcript", videoId] as const;

export function useTranscript(asset: VideoAsset | undefined, editing = false) {
  return useQuery({
    queryKey: [...transcriptQueryKey(asset?.id), asset?.scope, editing],
    enabled: !!asset,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (query) =>
      query.state.data?.status === "waiting" ||
      query.state.data?.status === "processing" ||
      query.state.data?.translationStatus === "processing"
        ? 5000
        : false,
    queryFn: async () => {
      if (!asset) throw new Error("Missing video");
      const api = ApiClient.api;
      if (editing)
        return (await api.transcriptControllerGetVideoTranscriptEditor(asset.id)).data.data;
      if (asset.scope === "lesson")
        return (await api.lessonControllerGetLessonVideoTranscript(asset.id)).data.data;
      if (asset.scope === "news")
        return (await api.newsControllerGetNewsVideoTranscript(asset.id)).data.data;
      return (await api.articlesControllerGetArticleVideoTranscript(asset.id)).data.data;
    },
  });
}
