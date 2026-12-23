import { useLocation } from "@remix-run/react";
import { VIDEO_EMBED_PROVIDERS } from "@repo/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { useThumbnail } from "~/api/queries/useThumbnail";
import { useTranscript } from "~/api/queries/useTranscript";
import { Icon } from "~/components/Icon";

import {
  DEFAULT_VIDEO_ASPECT_RATIO,
  formatVideoAspectRatio,
  getVideoAspectRatio,
  isVerticalVideoAspectRatio,
} from "./aspectRatio";
import { videoAsset } from "./transcripts/captions";
import { Transcript } from "./transcripts/Transcript";
import { VideoPlayer } from "./VideoPlayer";

import type { VideoCoverageTrackingOptions } from "./videoCoverage.types";
import type { CSSProperties, SyntheticEvent } from "react";
import type { VideoProvider } from "~/components/RichText/extensions/utils/video";

type Props = {
  src?: string | null;
  url?: string | null;
  provider?: VideoProvider;
  index?: number | null;
  onEnded?: (index: number | null) => void;
  coverageTracking?: VideoCoverageTrackingOptions;
  title?: string | null;
};

const VIDEO_PAUSE_EVENT = "mentingo:lesson-videos-pause";
const VIDEO_RESUME_EVENT = "mentingo:lesson-video-resume";

type ResumeVideoEvent = CustomEvent<{ resourceEntityId: string; requestId: number }>;

let playbackRequestId = 0;

export const pauseAllLessonVideos = () => {
  if (typeof window === "undefined") return;

  playbackRequestId += 1;
  window.dispatchEvent(new CustomEvent(VIDEO_PAUSE_EVENT, { detail: playbackRequestId }));
};

export const resumeLessonVideo = (resourceEntityId: string) => {
  if (typeof window === "undefined") return;

  playbackRequestId += 1;
  window.dispatchEvent(
    new CustomEvent<ResumeVideoEvent["detail"]>(VIDEO_RESUME_EVENT, {
      detail: { resourceEntityId, requestId: playbackRequestId },
    }),
  );
};

export function Video(props: Props) {
  if (videoAsset(props.src)) return <ResourceVideo key={props.src} {...props} />;
  return <VideoContent {...props} />;
}
function ResourceVideo(props: Props) {
  const { data } = useTranscript(videoAsset(props.src));
  const location = useLocation();
  return <VideoContent {...props} data={data} location={location} />;
}
function VideoContent({
  data,
  location = { search: "", key: "" },
  src,
  url,
  provider,
  index = null,
  onEnded,
  coverageTracking,
  title,
}: Props & {
  data?: ReturnType<typeof useTranscript>["data"];
  location?: { search: string; key: string };
}) {
  const { t } = useTranslation();

  const [time, setTime] = useState(0);
  const [seek, setSeek] = useState<{ seconds: number; request: number }>();
  const target = new URLSearchParams(location.search);
  const linked = !!src && target.get("video") === videoAsset(src)?.id && target.has("startMs");
  const [isActive, setIsActive] = useState(false);
  const [pauseRequestId, setPauseRequestId] = useState<number>();
  const [resumeRequestId, setResumeRequestId] = useState<number>();
  const [aspectRatio, setAspectRatio] = useState(DEFAULT_VIDEO_ASPECT_RATIO);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const { data: thumbnailUrl } = useThumbnail(src, provider);

  const resolvedUrl = src ?? url ?? null;
  const resolvedProvider = provider ?? null;

  const handleActivate = useCallback(() => {
    if (!resolvedUrl) return;

    setIsActive(true);

    containerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });

    if (coverageTracking?.resourceEntityId) {
      coverageTracking.onVideoActivated?.(coverageTracking.resourceEntityId);
    }
  }, [coverageTracking, resolvedUrl]);

  useEffect(() => {
    const handlePause = (event: Event) => {
      setPauseRequestId((event as CustomEvent<number>).detail);
    };

    const handleResume = (event: Event) => {
      const detail = (event as ResumeVideoEvent).detail;
      if (detail.resourceEntityId !== coverageTracking?.resourceEntityId) return;

      setResumeRequestId(detail.requestId);
      handleActivate();
    };

    window.addEventListener(VIDEO_PAUSE_EVENT, handlePause);
    window.addEventListener(VIDEO_RESUME_EVENT, handleResume);

    return () => {
      window.removeEventListener(VIDEO_PAUSE_EVENT, handlePause);
      window.removeEventListener(VIDEO_RESUME_EVENT, handleResume);
    };
  }, [coverageTracking?.resourceEntityId, handleActivate]);

  const appliedLink = useRef<string>();
  useEffect(() => {
    if (!linked || !data?.track || appliedLink.current === location.key) return;
    const milliseconds = Number(new URLSearchParams(location.search).get("startMs"));
    if (!Number.isFinite(milliseconds) || milliseconds < 0) return;
    appliedLink.current = location.key;
    setTime(milliseconds / 1000);
    setSeek({ seconds: milliseconds / 1000, request: ++playbackRequestId });
    setIsActive(true);
    containerRef.current?.scrollIntoView({ block: "center" });
  }, [linked, location.key, location.search, data?.track]);
  const handleThumbnailLoad = useCallback((event: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = event.currentTarget;

    const videoAspectRatio = getVideoAspectRatio(naturalWidth, naturalHeight);
    if (!videoAspectRatio) return;

    setAspectRatio(videoAspectRatio);
  }, []);

  const handleEnded = useCallback(() => {
    onEnded?.(index);
  }, [index, onEnded]);

  const aspectRatioStyle = useMemo(
    () =>
      ({
        aspectRatio: formatVideoAspectRatio(aspectRatio),
      }) satisfies CSSProperties,
    [aspectRatio],
  );
  const isVerticalVideo = isVerticalVideoAspectRatio(aspectRatio);
  const wrapperStyle = useMemo(
    () =>
      ({
        ...aspectRatioStyle,
        ...(isVerticalVideo ? { maxHeight: 600 } : {}),
      }) satisfies CSSProperties,
    [aspectRatioStyle, isVerticalVideo],
  );

  const playLabel = title
    ? t("richText.video.ariaLabel.playWithTitle", { title })
    : t("richText.video.ariaLabel.play");

  return (
    <div ref={containerRef} className="w-full">
      <div
        className="relative w-full overflow-hidden rounded-mds-field bg-black"
        style={wrapperStyle}
      >
        {isActive && resolvedUrl ? (
          <div className="relative size-full rounded-none bg-black">
            <VideoPlayer
              provider={resolvedProvider ?? VIDEO_EMBED_PROVIDERS.UNKNOWN}
              url={resolvedUrl}
              autoPlay={!linked}
              captions={data?.track}
              translations={data?.translations}
              translating={data?.translationStatus === "processing"}
              seekTo={seek?.seconds}
              seekRequestId={seek?.request}
              onTimeUpdate={data?.track ? setTime : undefined}
              focusOnMount
              onAspectRatioChange={setAspectRatio}
              onEnded={handleEnded}
              coverageTracking={coverageTracking}
              pauseRequestId={pauseRequestId}
              resumeRequestId={resumeRequestId}
              className="size-full"
            />
          </div>
        ) : (
          <button
            type="button"
            className="relative block size-full cursor-pointer overflow-hidden rounded-none bg-black disabled:cursor-default"
            onClick={handleActivate}
            disabled={!resolvedUrl}
            aria-label={playLabel}
          >
            <div className="absolute inset-0 z-10 grid place-items-center bg-gray-600/40">
              <span className="text-white h1">
                <Icon name="Play" className="size-24" />
              </span>
            </div>

            {thumbnailUrl?.url && (
              <img
                src={thumbnailUrl.url}
                alt=""
                onLoad={handleThumbnailLoad}
                className="absolute inset-0 size-full object-contain"
              />
            )}
          </button>
        )}
      </div>
      {data?.track && (
        <Transcript
          track={data.track}
          translations={data.translations}
          time={time}
          expanded={linked}
          seek={(seconds) => {
            setSeek({ seconds, request: ++playbackRequestId });
            if (!isActive) handleActivate();
          }}
        />
      )}
    </div>
  );
}
