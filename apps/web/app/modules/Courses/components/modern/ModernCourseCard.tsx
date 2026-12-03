import { Link } from "@remix-run/react";
import { PERMISSIONS, isAllowedIframeUrl, stripHtmlTags } from "@repo/shared";
import { formatDate } from "date-fns";
import { isEqual } from "lodash-es";
import { Check, Clock, Play } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { match, P } from "ts-pattern";

import DefaultPhotoCourse from "~/assets/svgs/default-photo-course.svg";
import { CardBadge } from "~/components/CardBadge";
import { Icon } from "~/components/Icon";
import { usePermissions } from "~/hooks/usePermissions";
import { cn } from "~/lib/utils";

import { formatDuration } from "../../utils/formatDuration";

import { doesExpandedCardCoverRowEdge, getExpandedCardOffset } from "./utils";

import type { CourseCardMediaState, ExpandedCardLayout } from "./ModernCourseCard.types";
import type { CSSProperties } from "react";

const VIDEO_PRELOAD_DELAY_MS = 1000;
const CARD_EXPAND_DELAY_MS = 300;
const CARD_TRANSITION_DURATION = "550ms";
const PANEL_TRANSITION_DURATION = "500ms";
const MEDIA_TRANSITION_DURATION = "650ms";
const CONTENT_TRANSITION_DURATION = "600ms";
const SMOOTH_EASE = "cubic-bezier(0.22,1,0.36,1)";
const ROW_HOVER_COUNT_KEY = "courseRowHoverCount";
const ROW_ELEVATED_Z_INDEX = "1000";
const EXPANDED_CARD_SCALE = 1.25;
const EXPANDED_CARD_VIEWPORT_MARGIN_PX = 12;
const EXPANDED_CARD_MIN_LIFT_PX = 8;
const PANEL_MAX_HEIGHT_PX = 220;
const ROW_ARROW_ZONE_WIDTH_PX = 112;
const COLLAPSED_CARD_LAYOUT: ExpandedCardLayout = {
  offset: { x: 0, y: 0 },
  coversRowEdge: false,
};

const getEmbedUrlWithParams = (url: string): string => {
  const separator = url.includes("?") ? "&" : "?";
  const params =
    "autoplay=true&muted=true&loop=true&preload=true&controls=0&rel=0&modestbranding=1";
  return `${url}${separator}${params}`;
};

type ModernCourseCardVariantProps =
  | { variant?: "carousel"; popoutEnabled?: boolean }
  | { variant: "picker"; onSelect: () => void; mediaState: CourseCardMediaState };

type ModernCourseCardProps = ModernCourseCardVariantProps & {
  id: string;
  title: string;
  description?: string | null;
  thumbnailUrl?: string | null;
  trailerUrl?: string | null;
  estimatedDurationMinutes?: number;
  lessonCount?: number;
  progressPercent?: number;
  className?: string;
  enrolled?: boolean;
  hasFreeChapters?: boolean;
  dueDate?: Date | null;
};

const ModernCourseCard = (props: ModernCourseCardProps) => {
  const {
    id,
    title,
    description,
    thumbnailUrl,
    trailerUrl,
    estimatedDurationMinutes,
    lessonCount,
    progressPercent,
    className,
    enrolled,
    hasFreeChapters,
    dueDate,
  } = props;
  const isPicker = props.variant === "picker";
  const popoutEnabled = props.variant !== "picker" && (props.popoutEnabled ?? true);
  const mediaState = isPicker ? props.mediaState : "idle";
  const { t } = useTranslation();
  const { hasAccess: canUpdateLearningProgress } = usePermissions({
    required: PERMISSIONS.LEARNING_PROGRESS_UPDATE,
  });
  const [isHovered, setIsHovered] = useState(false);
  const [showVideo, setShowVideo] = useState(false);
  const [isIframeLoaded, setIsIframeLoaded] = useState(false);
  const [expandedLayout, setExpandedLayout] = useState<ExpandedCardLayout>(COLLAPSED_CARD_LAYOUT);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const preloadTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const elevatedRowRef = useRef<HTMLElement | null>(null);

  const setRowElevated = (elevate: boolean) => {
    const row =
      elevatedRowRef.current ?? cardRef.current?.closest<HTMLElement>("[data-course-row]") ?? null;
    if (!row) return;

    if (elevate) {
      const currentCount = Number(row.dataset[ROW_HOVER_COUNT_KEY] || "0");
      const nextCount = currentCount + 1;
      row.dataset[ROW_HOVER_COUNT_KEY] = String(nextCount);
      row.style.position = "relative";
      row.style.zIndex = ROW_ELEVATED_Z_INDEX;
      elevatedRowRef.current = row;
      return;
    }

    const currentCount = Number(row.dataset[ROW_HOVER_COUNT_KEY] || "0");
    const nextCount = Math.max(0, currentCount - 1);
    if (nextCount === 0) {
      delete row.dataset[ROW_HOVER_COUNT_KEY];
      row.style.position = "";
      row.style.zIndex = "";
      elevatedRowRef.current = null;
      return;
    }

    row.dataset[ROW_HOVER_COUNT_KEY] = String(nextCount);
  };

  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const measureExpandedLayout = (): ExpandedCardLayout => {
    const card = cardRef.current;
    if (!card) return COLLAPSED_CARD_LAYOUT;

    const cardRect = card.getBoundingClientRect();
    const containerRect = card.closest("main")?.getBoundingClientRect();
    const rowRect = card.closest("[data-course-row]")?.getBoundingClientRect();

    const offset = getExpandedCardOffset({
      cardRect,
      panelHeight: Math.min(panelRef.current?.scrollHeight ?? 0, PANEL_MAX_HEIGHT_PX),
      bounds: {
        top: Math.max(containerRect?.top ?? 0, 0),
        right: Math.min(containerRect?.right ?? window.innerWidth, window.innerWidth),
        bottom: Math.min(containerRect?.bottom ?? window.innerHeight, window.innerHeight),
        left: Math.max(containerRect?.left ?? 0, 0),
      },
      scale: EXPANDED_CARD_SCALE,
      margin: EXPANDED_CARD_VIEWPORT_MARGIN_PX,
      minLift: EXPANDED_CARD_MIN_LIFT_PX,
    });

    const coversRowEdge = rowRect
      ? doesExpandedCardCoverRowEdge({
          cardRect,
          rowRect,
          offsetX: offset.x,
          scale: EXPANDED_CARD_SCALE,
          edgeWidth: ROW_ARROW_ZONE_WIDTH_PX,
        })
      : false;

    return { offset, coversRowEdge };
  };

  const { offset: expandedOffset, coversRowEdge } = expandedLayout;
  const isExpanded = isHovered && popoutEnabled;

  useEffect(() => {
    if (!isExpanded || !coversRowEdge) return;

    const row = cardRef.current?.closest<HTMLElement>("[data-course-row]");
    if (!row) return;

    row.dataset.cardOverArrows = "true";
    return () => {
      delete row.dataset.cardOverArrows;
    };
  }, [isExpanded, coversRowEdge]);

  useEffect(() => {
    setRowElevated(isHovered);
    return () => {
      setRowElevated(false);
    };
  }, [isHovered]);

  // 0 means the course has no duration estimate yet (e.g. seeded content), so show nothing.
  const durationLabel =
    estimatedDurationMinutes && estimatedDurationMinutes > 0
      ? formatDuration(estimatedDurationMinutes * 60, t)
      : undefined;

  const lessonsLabel = lessonCount
    ? t("studentCoursesView.modernView.lessonsCount", { count: lessonCount })
    : undefined;
  const roundedProgress = Math.min(100, Math.max(0, Math.round(progressPercent ?? 0)));
  const showProgress = roundedProgress > 0;
  // A finished course only shows "completed", even when it was also assigned with a due date.
  const statusBadge = match({ isCompleted: roundedProgress >= 100, hasDueDate: Boolean(dueDate) })
    .with({ isCompleted: true }, () => ({
      label: t("studentCoursesView.modernView.badge.completed"),
      title: undefined,
      Icon: Check,
      className: "bg-white text-primary-800",
    }))
    .with({ hasDueDate: true }, () => ({
      label: t("studentCoursesView.modernView.badge.assigned"),
      title: dueDate
        ? t("common.other.dueDate", { date: formatDate(dueDate, "dd.MM.yyyy") })
        : undefined,
      Icon: Clock,
      className: "bg-mds-accent text-black",
    }))
    .otherwise(() => null);
  const metaLabel = [durationLabel, lessonsLabel].filter(Boolean).join(" · ");

  // Not started → start, in progress → continue with the percentage, completed → repeat.
  const action = match(roundedProgress)
    .with(0, () => ({ label: t("studentCoursesView.modernView.hero.start"), percent: null }))
    .with(
      P.when((value) => value >= 100),
      () => ({ label: t("courseRepetition.repeat"), percent: null }),
    )
    .otherwise((value) => ({
      label: t("studentCoursesView.button.continue"),
      percent: `${value}%`,
    }));

  const isEmbed = useMemo(() => trailerUrl && isAllowedIframeUrl(trailerUrl), [trailerUrl]);
  const embedSrc = useMemo(
    () => (trailerUrl && isEmbed ? getEmbedUrlWithParams(trailerUrl) : null),
    [trailerUrl, isEmbed],
  );
  const nonFormattedDescription = useMemo(
    () => (description ? stripHtmlTags(description) : undefined),
    [description],
  );

  const isMediaActive = isPicker ? mediaState === "play" : isHovered;
  const shouldLoadMedia = !isPicker || mediaState !== "idle";

  useEffect(() => {
    if (isEmbed || !trailerUrl || !shouldLoadMedia) return;
    videoRef.current?.load();
  }, [trailerUrl, isEmbed, shouldLoadMedia]);

  useEffect(() => {
    if (!videoRef.current || isEmbed) return;

    if (isMediaActive) {
      videoRef.current.currentTime = 0;
      const playPromise = videoRef.current.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => undefined);
      }
    } else {
      videoRef.current.pause();
    }
  }, [isMediaActive, isEmbed]);

  useEffect(() => {
    // The picker reveals media once it is actually playing instead of after a hover delay.
    if (isPicker && isMediaActive) return;

    if (isHovered && trailerUrl) {
      if (preloadTimeoutRef.current) {
        clearTimeout(preloadTimeoutRef.current);
      }
      preloadTimeoutRef.current = setTimeout(() => {
        setShowVideo(true);
      }, VIDEO_PRELOAD_DELAY_MS);
      return;
    }

    if (preloadTimeoutRef.current) {
      clearTimeout(preloadTimeoutRef.current);
    }
    setShowVideo(false);
    setIsIframeLoaded(false);
  }, [isHovered, trailerUrl, isPicker, isMediaActive]);

  useEffect(() => {
    return () => {
      if (preloadTimeoutRef.current) {
        clearTimeout(preloadTimeoutRef.current);
      }
    };
  }, []);

  const image = (
    <>
      <img
        src={thumbnailUrl || DefaultPhotoCourse}
        alt={title}
        className="h-full w-full object-cover"
        onError={(event) => {
          (event.target as HTMLImageElement).src = DefaultPhotoCourse;
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black via-black/50 to-transparent"
      />
    </>
  );

  const isVideoVisible = isMediaActive && showVideo;
  // The title and progress stay on the image when the card expands; they only give way to a trailer.
  const isOverlayTextHidden = isVideoVisible;

  const surfaceStyle: CSSProperties = {
    transform: isExpanded
      ? `translate(${expandedOffset.x}px, ${expandedOffset.y}px) scale(${EXPANDED_CARD_SCALE})`
      : "translate(0px, 0px) scale(1)",
    transformOrigin: "center top",
    zIndex: isHovered ? 120 : 10,
    transitionDuration: CARD_TRANSITION_DURATION,
    transitionTimingFunction: SMOOTH_EASE,
    willChange: "transform",
  };

  const cardBody = (
    <>
      <div
        className={cn(
          "relative aspect-video overflow-hidden rounded-mds-field shadow-md transition-all",
          {
            "rounded-b-none shadow-none": isHovered && popoutEnabled,
            // Black only behind a trailer: under the image it bleeds through the anti-aliased
            // rounded corners as a dark rim.
            "bg-black": isVideoVisible,
          },
        )}
        style={{
          transitionDuration: CARD_TRANSITION_DURATION,
          transitionTimingFunction: SMOOTH_EASE,
        }}
      >
        {(statusBadge || (canUpdateLearningProgress && hasFreeChapters && !enrolled)) && (
          <div
            className="absolute inset-x-mds-12 top-mds-12 z-30 flex flex-col items-start gap-y-mds-4 transition-[opacity,transform]"
            style={{
              opacity: isOverlayTextHidden ? 0 : 1,
              // Undo the card's hover scale so badges keep their size while the card grows.
              transform: isExpanded ? `scale(${1 / EXPANDED_CARD_SCALE})` : "scale(1)",
              transformOrigin: "top left",
              transitionDuration: CARD_TRANSITION_DURATION,
              transitionTimingFunction: SMOOTH_EASE,
            }}
          >
            {canUpdateLearningProgress && hasFreeChapters && !enrolled && (
              <CardBadge variant="successFilled">
                <Icon name="FreeRight" className="w-4" />
                {t("studentCoursesView.other.freeLessons")}
              </CardBadge>
            )}
            {statusBadge && (
              <span
                title={statusBadge.title}
                className={cn(
                  "inline-flex w-fit items-center gap-x-mds-4 rounded-mds-pill px-mds-8 py-mds-4 font-mds-display text-xs font-semibold uppercase leading-none tracking-[0.08em]",
                  statusBadge.className,
                )}
              >
                <statusBadge.Icon
                  className="size-3 shrink-0 -translate-y-px"
                  strokeWidth={2.5}
                  aria-hidden
                />
                {statusBadge.label}
              </span>
            )}
          </div>
        )}

        {trailerUrl ? (
          <>
            <div
              className={cn(
                "absolute inset-0 transition-opacity",
                isVideoVisible ? "opacity-0" : "opacity-100",
              )}
              style={{ transitionDuration: MEDIA_TRANSITION_DURATION }}
            >
              {image}
            </div>

            {isEmbed && embedSrc ? (
              <iframe
                sandbox="allow-scripts allow-presentation"
                src={isMediaActive ? embedSrc : undefined}
                className={cn(
                  "absolute inset-0 h-full w-full border-0 transition-opacity pointer-events-none no-controls",
                  isVideoVisible && isIframeLoaded ? "opacity-100" : "opacity-0",
                )}
                style={{ transitionDuration: MEDIA_TRANSITION_DURATION }}
                allow="autoplay; encrypted-media"
                title={title}
                onLoad={() => {
                  setIsIframeLoaded(true);
                  if (isPicker) setShowVideo(true);
                }}
              />
            ) : (
              <video
                ref={videoRef}
                src={shouldLoadMedia ? trailerUrl : undefined}
                preload="auto"
                className={cn(
                  "absolute inset-0 h-full w-full object-cover transition-opacity pointer-events-none",
                  isVideoVisible ? "opacity-100" : "opacity-0",
                )}
                style={{ transitionDuration: MEDIA_TRANSITION_DURATION }}
                muted
                loop
                playsInline
                autoPlay={!isPicker}
                controls={false}
                onPlaying={() => {
                  if (isPicker) setShowVideo(true);
                }}
              />
            )}
          </>
        ) : (
          <div className="absolute inset-0">{image}</div>
        )}

        <div
          className="absolute inset-x-mds-16 bottom-mds-16 z-20 flex flex-col gap-y-mds-12 transition-opacity ease-out"
          style={{
            opacity: isOverlayTextHidden ? 0 : 1,
            transitionDuration: CONTENT_TRANSITION_DURATION,
          }}
        >
          <h3 className="line-clamp-2 break-words font-mds-display text-[length:var(--mds-text-body-lg-size)] font-semibold leading-tight tracking-[0.02em] text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.6)]">
            {title}
          </h3>
          {showProgress && (
            <div
              role="progressbar"
              aria-label={title}
              aria-valuenow={roundedProgress}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1 overflow-hidden rounded-mds-pill bg-[color-mix(in_srgb,var(--color-white)_35%,transparent)]"
            >
              <div
                className="h-full rounded-mds-pill bg-primary transition-all ease-out"
                style={{
                  width: `${roundedProgress}%`,
                  transitionDuration: CONTENT_TRANSITION_DURATION,
                }}
              />
            </div>
          )}
        </div>
      </div>

      {!isPicker && (
        <div
          ref={panelRef}
          className="overflow-hidden rounded-b-mds-field bg-mds-bg-surface shadow-xl transition-all"
          style={{
            maxHeight: isHovered ? `${PANEL_MAX_HEIGHT_PX}px` : "0px",
            opacity: isHovered ? 1 : 0,
            transitionDuration: PANEL_TRANSITION_DURATION,
            transitionTimingFunction: SMOOTH_EASE,
            transitionDelay: isHovered ? "0.1s" : "0s",
          }}
        >
          {/* The expanded card is scaled 1.25×, so meta and description are set smaller to read at
              12px and 14px on screen. */}
          <div className="flex flex-col gap-y-mds-4 px-mds-12 pb-mds-12 pt-mds-8">
            <div className="mb-mds-4 flex min-w-0 items-center gap-x-mds-8">
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
              >
                <Play className="size-4 translate-x-px" />
              </span>
              <span className="truncate font-mds-display text-[0.625rem] font-semibold uppercase tracking-[0.1em] text-mds-text">
                {action.label}
              </span>
              {action.percent && (
                <span className="ml-auto text-[0.625rem] font-bold text-primary-700">
                  {action.percent}
                </span>
              )}
            </div>

            {metaLabel && <p className="truncate text-[0.6rem] text-mds-text-muted">{metaLabel}</p>}

            {nonFormattedDescription && (
              <p className="line-clamp-2 text-[0.7rem] leading-normal text-mds-text">
                {nonFormattedDescription}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );

  return (
    <div
      ref={cardRef}
      data-testid={title}
      className={cn(
        "group relative block w-full max-w-md cursor-pointer overflow-visible",
        className,
      )}
      onMouseEnter={() => {
        if (isPicker) return;

        timeoutRef.current = setTimeout(() => {
          if (popoutEnabled) setExpandedLayout(measureExpandedLayout());
          setIsHovered(true);
        }, CARD_EXPAND_DELAY_MS);
      }}
      onMouseLeave={() => {
        // Picker media follows the viewport; hiding it here would never be undone.
        if (isPicker) return;
        if (timeoutRef.current) clearTimeout(timeoutRef.current);

        setIsHovered(false);
        setShowVideo(false);
      }}
    >
      <div className="aspect-video w-full" />

      {props.variant === "picker" ? (
        <button
          type="button"
          onClick={props.onSelect}
          data-testid="modern-course-card-select"
          className="absolute inset-0 text-left transition-transform"
          style={surfaceStyle}
        >
          {cardBody}
        </button>
      ) : (
        <Link
          to={`/course/${id}`}
          data-testid="modern-course-card-link"
          className="absolute inset-0 transition-transform"
          style={surfaceStyle}
          tabIndex={0}
        >
          {cardBody}
        </Link>
      )}
    </div>
  );
};

const areModernCourseCardPropsEqual = (
  previousProps: ModernCourseCardProps,
  nextProps: ModernCourseCardProps,
) => isEqual(previousProps, nextProps);

export default memo(ModernCourseCard, areModernCourseCardPropsEqual);
