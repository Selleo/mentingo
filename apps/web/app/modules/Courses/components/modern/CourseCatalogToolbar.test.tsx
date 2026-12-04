import { createRemixStub } from "@remix-run/testing";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "~/utils/mocks/matchMedia.mock";
import { renderWith } from "~/utils/testUtils";

import { CourseCatalogToolbar } from "./CourseCatalogToolbar";

const CATEGORIES = [
  { id: "category-business", title: "Business" },
  { id: "category-leadership", title: "Leadership" },
];

describe("CourseCatalogToolbar", () => {
  it("jumps to the category of the chosen chip", () => {
    const onCategorySelect = vi.fn();

    renderWith().render(
      <CourseCatalogToolbar
        categories={CATEGORIES}
        searchValue=""
        onSearchChange={vi.fn()}
        onCategorySelect={onCategorySelect}
        completedCount={0}
        onCompletedSelect={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Leadership" }));

    expect(onCategorySelect).toHaveBeenCalledWith("category-leadership");
  });

  it("passes the typed search phrase on", () => {
    const onSearchChange = vi.fn();

    renderWith().render(
      <CourseCatalogToolbar
        categories={CATEGORIES}
        searchValue=""
        onSearchChange={onSearchChange}
        onCategorySelect={vi.fn()}
        completedCount={0}
        onCompletedSelect={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "AI" } });

    expect(onSearchChange).toHaveBeenCalledWith("AI");
  });

  it("offers a shortcut to the completed courses only when there are some", () => {
    const onCompletedSelect = vi.fn();
    const renderToolbar = (completedCount: number) =>
      renderWith().render(
        <CourseCatalogToolbar
          categories={CATEGORIES}
          searchValue=""
          onSearchChange={vi.fn()}
          onCategorySelect={vi.fn()}
          completedCount={completedCount}
          onCompletedSelect={onCompletedSelect}
        />,
      );

    const { unmount } = renderToolbar(0);
    expect(screen.queryByTestId("course-catalog-completed-shortcut")).not.toBeInTheDocument();
    unmount();

    renderToolbar(3);
    const shortcut = screen.getByTestId("course-catalog-completed-shortcut");
    expect(shortcut).toHaveTextContent("3");

    fireEvent.click(shortcut);

    expect(onCompletedSelect).toHaveBeenCalledTimes(1);
  });

  it("links to the categories view only for users who can edit categories", () => {
    const renderToolbar = (canEditCategories: boolean) => {
      const RemixStub = createRemixStub([
        {
          path: "/",
          Component: () => (
            <CourseCatalogToolbar
              categories={CATEGORIES}
              searchValue=""
              onSearchChange={vi.fn()}
              onCategorySelect={vi.fn()}
              completedCount={0}
              onCompletedSelect={vi.fn()}
              canEditCategories={canEditCategories}
            />
          ),
        },
      ]);

      return renderWith().render(<RemixStub />);
    };

    const { unmount } = renderToolbar(false);
    expect(screen.queryByTestId("course-catalog-edit-categories")).not.toBeInTheDocument();
    unmount();

    renderToolbar(true);
    expect(screen.getByTestId("course-catalog-edit-categories")).toHaveAttribute(
      "href",
      "/admin/categories",
    );
  });

  describe("on mobile", () => {
    const MANY_CATEGORIES = Array.from({ length: 6 }, (_category, index) => ({
      id: `category-${index}`,
      title: `Category ${index}`,
    }));
    const CHIP_WIDTH_PX = 90;
    const CHIP_HEIGHT_PX = 30;
    const MORE_CHIP_WIDTH_PX = 50;
    const ROW_WIDTH_PX = 200;

    const stubbedProperties = ["offsetTop", "offsetLeft", "offsetWidth", "clientWidth"] as const;
    const originalDescriptors = new Map(
      stubbedProperties.map((property) => [
        property,
        Object.getOwnPropertyDescriptor(HTMLElement.prototype, property),
      ]),
    );

    // jsdom has no layout, so lay the chips out two per row by their label.
    const stubChipLayout = () => {
      const chipIndex = (element: HTMLElement) =>
        Number(element.textContent?.match(/^Category (\d+)$/)?.[1] ?? -1);

      Object.defineProperty(HTMLElement.prototype, "offsetTop", {
        configurable: true,
        get(this: HTMLElement) {
          return Math.floor(Math.max(chipIndex(this), 0) / 2) * CHIP_HEIGHT_PX;
        },
      });
      Object.defineProperty(HTMLElement.prototype, "offsetLeft", {
        configurable: true,
        get(this: HTMLElement) {
          return (Math.max(chipIndex(this), 0) % 2) * CHIP_WIDTH_PX;
        },
      });
      Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
        configurable: true,
        get(this: HTMLElement) {
          return chipIndex(this) >= 0 ? CHIP_WIDTH_PX : MORE_CHIP_WIDTH_PX;
        },
      });
      Object.defineProperty(HTMLElement.prototype, "clientWidth", {
        configurable: true,
        get: () => ROW_WIDTH_PX,
      });
    };

    afterEach(() => {
      originalDescriptors.forEach((descriptor, property) => {
        if (descriptor) Object.defineProperty(HTMLElement.prototype, property, descriptor);
      });
    });

    it("folds the chips beyond two rows into a +X more chip that unfolds them", () => {
      stubChipLayout();

      renderWith().render(
        <CourseCatalogToolbar
          categories={MANY_CATEGORIES}
          searchValue=""
          onSearchChange={vi.fn()}
          onCategorySelect={vi.fn()}
          completedCount={0}
          onCompletedSelect={vi.fn()}
        />,
      );

      // Two rows hold four chips, but "+X more" only fits after the third one.
      expect(screen.getAllByTestId("course-catalog-category-chip")).toHaveLength(3);

      fireEvent.click(screen.getByTestId("course-catalog-categories-more"));

      expect(screen.getAllByTestId("course-catalog-category-chip")).toHaveLength(6);
      expect(screen.getByTestId("course-catalog-categories-more")).toHaveAttribute(
        "aria-expanded",
        "true",
      );
    });
  });
});
