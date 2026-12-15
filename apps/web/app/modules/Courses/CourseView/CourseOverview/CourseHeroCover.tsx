import { COURSE_HERO_PLACEHOLDER_BACKGROUND } from "./courseHeroPlaceholder";

import type { ReactNode } from "react";

type CourseHeroCoverProps = {
  alt: string;
  children?: ReactNode;
  imagePosition?: number;
  imageUrl?: string;
};

/** Course cover photo on the right of the course hero, with room for overlaid controls. */
export default function CourseHeroCover({
  alt,
  children,
  imagePosition = 50,
  imageUrl,
}: CourseHeroCoverProps) {
  return (
    <div className="relative aspect-video w-full min-w-0 overflow-hidden rounded-mds-card shadow-md">
      <div
        role="img"
        aria-label={alt}
        style={{
          backgroundImage: COURSE_HERO_PLACEHOLDER_BACKGROUND,
          backgroundPosition: `center ${imagePosition}%`,
        }}
        className="absolute inset-0 size-full bg-cover bg-no-repeat"
      >
        {imageUrl && (
          <img
            src={imageUrl}
            alt=""
            aria-hidden="true"
            loading="eager"
            className="size-full object-cover"
            style={{ objectPosition: `center ${imagePosition}%` }}
          />
        )}
      </div>
      {children}
    </div>
  );
}
