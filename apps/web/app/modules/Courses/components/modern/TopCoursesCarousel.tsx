import { useEffect, useState } from "react";

import {
  type CarouselApi,
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "~/components/ui/carousel";
import { cn } from "~/lib/utils";

import { COURSE_RAIL_ARROW_CLASS_NAME, COURSE_RAIL_ARROW_ICON_CLASS_NAME } from "./courseRailArrow";
import ModernCourseCard from "./ModernCourseCard";

import type { GetTopCoursesResponse } from "~/api/generated-api";

type TopCoursesCarouselProps = {
  courses: GetTopCoursesResponse["data"];
};

const TopCoursesCarousel = ({ courses }: TopCoursesCarouselProps) => {
  const [carouselApi, setCarouselApi] = useState<CarouselApi | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const popoutEnabled = true;

  useEffect(() => {
    if (!carouselApi) return;

    const updateScrollState = () => {
      setCanScrollPrev(carouselApi.canScrollPrev());
      setCanScrollNext(carouselApi.canScrollNext());
    };

    updateScrollState();
    carouselApi.on("select", updateScrollState);
    carouselApi.on("reInit", updateScrollState);

    return () => {
      carouselApi.off("select", updateScrollState);
      carouselApi.off("reInit", updateScrollState);
    };
  }, [carouselApi]);

  if (!courses?.length) return null;

  const renderRank = (rank: number) => (
    <div className="pointer-events-none absolute -left-20 top-3 h-52 w-32">
      <svg className="h-full w-full" viewBox="0 0 160 190" fill="none">
        <text
          x="50%"
          y="50%"
          dominantBaseline="middle"
          textAnchor="middle"
          className="fill-zinc-200 stroke-zinc-300"
          style={{
            fontSize: "230px",
            fontWeight: "900",
            strokeWidth: "2px",
          }}
        >
          {rank}
        </text>
      </svg>
    </div>
  );

  return (
    <section className="relative group px-4 md:px-8" data-course-row data-testid="course-row">
      <Carousel
        opts={{ align: "start", slidesToScroll: 1, skipSnaps: false }}
        setApi={setCarouselApi}
      >
        <CarouselContent
          // 62px puts the ink of the first rank ("1") where the heading text starts.
          className="gap-24 pr-4 mt-mds-12 md:pr-8 ml-[62px]"
          viewportClassName="overflow-x-visible"
        >
          {courses.map((course, index) => (
            <CarouselItem key={course.id} className="w-[360px] md:w-[400px] !basis-auto">
              <div className="relative pl-6">
                {renderRank(index + 1)}
                <ModernCourseCard
                  id={course.id}
                  title={course.title}
                  description={course.description}
                  thumbnailUrl={course.thumbnailUrl}
                  trailerUrl={course.trailerUrl}
                  estimatedDurationMinutes={course.estimatedDurationMinutes}
                  lessonCount={course.lessonCount}
                  className="w-[320px] max-w-none md:w-[360px]"
                  enrolled={course.enrolled}
                  hasFreeChapters={course.hasFreeChapters}
                  dueDate={course.dueDate ? new Date(course.dueDate) : null}
                  popoutEnabled={popoutEnabled}
                />
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>

        {canScrollPrev && (
          <CarouselPrevious
            iconSize={24}
            icon="arrow"
            iconClassName={COURSE_RAIL_ARROW_ICON_CLASS_NAME}
            className={cn(COURSE_RAIL_ARROW_CLASS_NAME, "left-0 z-[150]")}
          />
        )}
        {canScrollNext && (
          <CarouselNext
            iconSize={24}
            icon="arrow"
            iconClassName={COURSE_RAIL_ARROW_ICON_CLASS_NAME}
            className={cn(COURSE_RAIL_ARROW_CLASS_NAME, "right-0 z-[150]")}
          />
        )}
      </Carousel>
      {canScrollPrev && (
        <div
          aria-hidden
          data-testid="course-row-arrow-block-left"
          className="absolute inset-y-0 left-0 z-[140] w-28 pointer-events-auto group-data-[card-over-arrows]:pointer-events-none"
        />
      )}
      {canScrollNext && (
        <div
          aria-hidden
          data-testid="course-row-arrow-block-right"
          className="absolute inset-y-0 right-0 z-[140] w-28 pointer-events-auto group-data-[card-over-arrows]:pointer-events-none"
        />
      )}
      {canScrollPrev && (
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-data-[card-over-arrows]:!opacity-0">
          <div className="h-full w-full bg-gradient-to-r from-white via-white/80 to-white/0" />
        </div>
      )}
      {canScrollNext && (
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-data-[card-over-arrows]:!opacity-0">
          <div className="h-full w-full bg-gradient-to-l from-white via-white/80 to-white/0" />
        </div>
      )}
    </section>
  );
};

export default TopCoursesCarousel;
