import { Link } from "@remix-run/react";
import { ArrowLeft, ArrowRight, Check, Pencil } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { SearchInput } from "~/components/SearchInput/SearchInput";
import { Button } from "~/components/ui/button";
import { useMediaQuery } from "~/hooks/useMediaQuery";
import { cn } from "~/lib/utils";

type CourseCatalogToolbarCategory = { id: string; title: string };

type CourseCatalogToolbarProps = {
  categories: CourseCatalogToolbarCategory[];
  searchValue: string;
  onSearchChange: (value: string) => void;
  onCategorySelect: (categoryId: string) => void;
  completedCount: number;
  onCompletedSelect: () => void;
  canEditCategories?: boolean;
};

type ScrollDirection = -1 | 1;

// Share of the visible chip strip moved by one arrow click; the rest stays in view for context.
const CHIP_SCROLL_STEP = 0.8;
// Secondary icon button that turns the tenant colour on hover (primary-700 keeps 3:1 on white).
// Arrows keep their space but stay invisible until the pointer is over the strip, or one is
// focused with the keyboard, so the chips don't jump when they appear.
const CHIP_ARROW_CLASS_NAME =
  "size-8 shrink-0 opacity-0 transition-opacity duration-mds-control hover:border-primary-700 hover:text-primary-700 focus-visible:opacity-100 group-hover/chips:opacity-100";
// Sub-pixel scroll positions would otherwise keep an arrow visible at the very end.
const SCROLL_EDGE_TOLERANCE_PX = 1;
// Below this width the chips wrap into rows instead of scrolling sideways.
const TABLET_MEDIA_QUERY = "(min-width: 768px)";
// Rows of chips shown on mobile before the rest folds into "+X more".
const MOBILE_CHIP_ROWS = 2;

const CHIP_BASE_CLASS_NAME =
  "shrink-0 whitespace-nowrap rounded-mds-pill border border-transparent font-semibold text-mds-text-muted transition-colors duration-mds-control hover:border-mds-border hover:bg-mds-bg-surface hover:text-mds-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--mds-color-focus-outline)]";
const DESKTOP_CHIP_CLASS_NAME = cn(
  CHIP_BASE_CLASS_NAME,
  "h-8 px-mds-12 text-[length:var(--mds-text-body-sm-size)]",
);
// Smaller chips on phones so two rows show more categories.
const MOBILE_CHIP_CLASS_NAME = cn(
  CHIP_BASE_CLASS_NAME,
  "h-7 px-mds-8 text-[length:var(--mds-text-button-sm-size)]",
);
// "+X more" / "Show less" read as actions, so they keep a visible outline.
const MOBILE_TOGGLE_CLASS_NAME = cn(
  MOBILE_CHIP_CLASS_NAME,
  "border-mds-border text-mds-text hover:border-primary-700 hover:text-primary-700",
);

type CategoryChipsProps = {
  categories: CourseCatalogToolbarCategory[];
  onCategorySelect: (categoryId: string) => void;
};

// Counts how many chips fit in the first rows together with the "+X more" chip after them.
const countChipsFittingRows = (measureLayer: HTMLElement) => {
  const elements = Array.from(measureLayer.children) as HTMLElement[];
  const moreChip = elements.at(-1);
  const chips = elements.slice(0, -1);
  if (!moreChip || chips.length === 0) return chips.length;

  const rowTops = Array.from(new Set(chips.map((chip) => chip.offsetTop))).sort(
    (first, second) => first - second,
  );
  if (rowTops.length <= MOBILE_CHIP_ROWS) return chips.length;

  const lastRowTop = rowTops[MOBILE_CHIP_ROWS - 1];
  const gap = parseFloat(getComputedStyle(measureLayer).columnGap) || 0;
  let fittingCount = chips.filter((chip) => chip.offsetTop <= lastRowTop).length;

  while (fittingCount > 0) {
    const lastChip = chips[fittingCount - 1];
    // A chip on an earlier row leaves the last row free for "+X more".
    if (lastChip.offsetTop < lastRowTop) break;

    const moreChipEnd = lastChip.offsetLeft + lastChip.offsetWidth + gap + moreChip.offsetWidth;
    if (moreChipEnd <= measureLayer.clientWidth) break;

    fittingCount -= 1;
  }

  return fittingCount;
};

// Phones: chips wrap into two rows; the rest hides behind "+X more", which unfolds them all.
const MobileCategoryChips = ({ categories, onCategorySelect }: CategoryChipsProps) => {
  const { t } = useTranslation();
  const measureRef = useRef<HTMLDivElement | null>(null);
  const [fittingCount, setFittingCount] = useState(categories.length);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const measureLayer = measureRef.current;
    if (!measureLayer) return;

    let isActive = true;
    const updateFittingCount = () => {
      if (isActive) setFittingCount(countChipsFittingRows(measureLayer));
    };

    updateFittingCount();
    const resizeObserver =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateFittingCount);
    resizeObserver?.observe(measureLayer);
    void document.fonts?.ready.then(updateFittingCount);

    return () => {
      isActive = false;
      resizeObserver?.disconnect();
    };
  }, [categories]);

  const hiddenCount = categories.length - fittingCount;
  const visibleCategories = isExpanded ? categories : categories.slice(0, fittingCount);

  return (
    <nav
      aria-label={t("studentCoursesView.modernView.catalogToolbar.categoriesLabel")}
      className="relative flex w-full flex-wrap gap-mds-4"
    >
      {visibleCategories.map((category) => (
        <button
          key={category.id}
          type="button"
          onClick={() => onCategorySelect(category.id)}
          data-testid="course-catalog-category-chip"
          className={MOBILE_CHIP_CLASS_NAME}
        >
          {category.title}
        </button>
      ))}

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setIsExpanded((expanded) => !expanded)}
          aria-expanded={isExpanded}
          data-testid="course-catalog-categories-more"
          className={MOBILE_TOGGLE_CLASS_NAME}
        >
          {isExpanded
            ? t("studentCoursesView.modernView.catalogToolbar.fewerCategories")
            : t("studentCoursesView.modernView.catalogToolbar.moreCategories", {
                count: hiddenCount,
              })}
        </button>
      )}

      {/* Invisible copy of every chip, used only to measure which fit in two rows. */}
      <div
        ref={measureRef}
        aria-hidden
        className="pointer-events-none invisible absolute inset-x-0 top-0 flex flex-wrap gap-mds-4"
      >
        {categories.map((category) => (
          <span
            key={category.id}
            className={cn(MOBILE_CHIP_CLASS_NAME, "inline-flex items-center")}
          >
            {category.title}
          </span>
        ))}
        <span className={cn(MOBILE_TOGGLE_CLASS_NAME, "inline-flex items-center")}>
          {t("studentCoursesView.modernView.catalogToolbar.moreCategories", {
            count: categories.length,
          })}
        </span>
      </div>
    </nav>
  );
};

// Tablet and desktop: one scrollable row; arrows appear on the side that has more chips to show.
const DesktopCategoryChips = ({ categories, onCategorySelect }: CategoryChipsProps) => {
  const { t } = useTranslation();
  const chipsRef = useRef<HTMLElement | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  const updateScrollState = useCallback(() => {
    const chips = chipsRef.current;
    if (!chips) return;

    const maxScrollLeft = chips.scrollWidth - chips.clientWidth;
    setCanScrollPrev(chips.scrollLeft > SCROLL_EDGE_TOLERANCE_PX);
    setCanScrollNext(chips.scrollLeft < maxScrollLeft - SCROLL_EDGE_TOLERANCE_PX);
  }, []);

  useEffect(() => {
    const chips = chipsRef.current;
    if (!chips) return;

    let isActive = true;
    const updateIfActive = () => {
      if (isActive) updateScrollState();
    };

    updateScrollState();
    chips.addEventListener("scroll", updateScrollState, { passive: true });

    // The strip keeps its width while its chips change size (new categories, the web font loading),
    // so watch the chips as well as the strip.
    const resizeObserver =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateIfActive);
    resizeObserver?.observe(chips);
    Array.from(chips.children).forEach((chip) => resizeObserver?.observe(chip));
    void document.fonts?.ready.then(updateIfActive);

    return () => {
      isActive = false;
      chips.removeEventListener("scroll", updateScrollState);
      resizeObserver?.disconnect();
    };
  }, [categories, updateScrollState]);

  // Fade the side that has more chips hidden behind it.
  const fadeMask = `linear-gradient(to right, ${
    canScrollPrev ? "transparent, black var(--mds-space-48)" : "black"
  }, ${canScrollNext ? "black calc(100% - var(--mds-space-48)), transparent" : "black"})`;

  const scrollChips = (direction: ScrollDirection) => {
    const chips = chipsRef.current;
    if (!chips) return;

    chips.scrollBy({ left: direction * chips.clientWidth * CHIP_SCROLL_STEP, behavior: "smooth" });
  };

  return (
    // The strip claims at least 20rem, so the shortcut buttons wrap to their own line before the
    // chips get squeezed down to one or two.
    <div className="group/chips flex min-w-80 flex-1 items-center gap-x-mds-4">
      {canScrollPrev && (
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className={CHIP_ARROW_CLASS_NAME}
          onClick={() => scrollChips(-1)}
          aria-label={t("studentCoursesView.modernView.catalogToolbar.previousCategories")}
          data-testid="course-catalog-categories-previous"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </Button>
      )}

      <nav
        ref={chipsRef}
        aria-label={t("studentCoursesView.modernView.catalogToolbar.categoriesLabel")}
        className="flex min-w-0 flex-1 gap-x-mds-4 overflow-x-auto p-mds-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ maskImage: fadeMask, WebkitMaskImage: fadeMask }}
      >
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => onCategorySelect(category.id)}
            data-testid="course-catalog-category-chip"
            className={DESKTOP_CHIP_CLASS_NAME}
          >
            {category.title}
          </button>
        ))}
      </nav>

      {canScrollNext && (
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className={CHIP_ARROW_CLASS_NAME}
          onClick={() => scrollChips(1)}
          aria-label={t("studentCoursesView.modernView.catalogToolbar.nextCategories")}
          data-testid="course-catalog-categories-next"
        >
          <ArrowRight className="size-4" aria-hidden />
        </Button>
      )}
    </div>
  );
};

// Bar under "Continue learning": search over the catalogue and category chips that jump to the
// matching category row.
export const CourseCatalogToolbar = ({
  categories,
  searchValue,
  onSearchChange,
  onCategorySelect,
  completedCount,
  onCompletedSelect,
  canEditCategories = false,
}: CourseCatalogToolbarProps) => {
  const { t } = useTranslation();
  const searchLabel = t("studentCoursesView.modernView.catalogToolbar.searchPlaceholder");
  const isTabletOrWider = useMediaQuery(TABLET_MEDIA_QUERY);
  const CategoryChips = isTabletOrWider ? DesktopCategoryChips : MobileCategoryChips;

  return (
    <div className="flex flex-wrap items-center gap-mds-8 px-4 md:px-8">
      <SearchInput
        fieldSize="sm"
        clearable
        value={searchValue}
        onChange={(event) => onSearchChange(event.target.value)}
        placeholder={searchLabel}
        aria-label={searchLabel}
        data-testid="course-catalog-search"
        wrapperClassName="w-full shrink-0 grow-0 md:w-72"
        className="max-w-none"
      />

      {categories.length > 0 && (
        <CategoryChips categories={categories} onCategorySelect={onCategorySelect} />
      )}

      {(completedCount > 0 || canEditCategories) && (
        <div className="flex shrink-0 flex-wrap items-center gap-mds-8">
          {completedCount > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onCompletedSelect}
              data-testid="course-catalog-completed-shortcut"
              className="shrink-0 gap-x-mds-8"
            >
              <Check className="size-4" aria-hidden />
              {t("studentCoursesView.modernView.catalogToolbar.completedShortcut", {
                count: completedCount,
              })}
            </Button>
          )}

          {canEditCategories && (
            <Button
              asChild
              variant="secondary"
              size="sm"
              className="shrink-0 gap-x-mds-8"
              data-testid="course-catalog-edit-categories"
            >
              <Link to="/admin/categories">
                <Pencil className="size-4" aria-hidden />
                {t("studentCoursesView.modernView.catalogToolbar.editCategories")}
              </Link>
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
