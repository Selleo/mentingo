import { render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";

import enTranslations from "~/locales/en/translation.json";

import { ContentViewer } from "./Viever";

vi.mock("~/api/queries/useThumbnail", () => ({
  useThumbnail: () => ({ data: undefined }),
}));

const VIDEO_CONTENT =
  '<div data-node-type="video" data-source-type="external" data-provider="unknown" data-src="https://example.com/video.mp4"></div>';

describe("ContentViewer video title", () => {
  it("names the video play button after the lesson title", async () => {
    const i18n = createInstance();

    await i18n.init({
      lng: "en",
      resources: { en: { translation: enTranslations } },
      interpolation: { escapeValue: false },
    });

    render(
      <I18nextProvider i18n={i18n}>
        <ContentViewer content={VIDEO_CONTENT} videoTitle="Intro" />
      </I18nextProvider>,
    );

    expect(await screen.findByRole("button", { name: "Play video: Intro" })).toBeInTheDocument();
  });
});

it("collects attributed images in a single closed section and leaves ordinary images intact", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { translation: enTranslations } } });
  const image =
    '<div data-node-type="image" data-src="/api/lesson/lesson-resource/abc" data-alt="Seagrass" data-commons-credit="123-800-600-744"></div>';
  const free =
    '<div data-node-type="image" data-src="/api/lesson/lesson-resource/free" data-alt="Ocean"></div>';
  render(
    <I18nextProvider i18n={i18n}>
      <ContentViewer content={image + free + image} />
    </I18nextProvider>,
  );
  const summary = await screen.findByText("Image credits");
  expect(summary.closest("details")).not.toHaveAttribute("open");
  expect(screen.getAllByAltText("Seagrass")[0].style.objectPosition).toBe("top");
  expect(screen.getByAltText("Ocean").style.objectPosition).toBe("");
  summary.click();
  expect(screen.getByRole("link", { name: "Seagrass" })).toHaveAttribute(
    "href",
    "https://commons.wikimedia.org/?curid=123",
  );
  expect(screen.getByRole("link", { name: "CC BY 4.0" })).toBeVisible();
});

it("updates the credits when an image is replaced in the same lesson editor", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { translation: enTranslations } } });
  const onChange = vi.fn();
  const onEditorReady = vi.fn();
  const lesson = (content: string) => (
    <I18nextProvider i18n={i18n}>
      <ContentViewer content={content} editable onChange={onChange} onEditorReady={onEditorReady} />
    </I18nextProvider>
  );

  const { rerender } = render(
    lesson(
      '<div data-node-type="image" data-src="/api/lesson/lesson-resource/abc" data-alt="Seagrass" data-commons-credit="123-800-600-744"></div>',
    ),
  );
  const summary = await screen.findByText("Image credits");
  summary.click();
  expect(screen.getByRole("link", { name: "Seagrass" })).toBeVisible();

  rerender(
    lesson(
      '<div data-node-type="image" data-src="/api/lesson/lesson-resource/def" data-alt="Kelp" data-commons-credit="456-800-600-744"></div>',
    ),
  );
  expect(await screen.findByRole("link", { name: "Kelp" })).toHaveAttribute(
    "href",
    "https://commons.wikimedia.org/?curid=456",
  );
  expect(screen.queryByRole("link", { name: "Seagrass" })).not.toBeInTheDocument();

  rerender(lesson("<p>Text only</p>"));
  expect(await screen.findByText("Text only")).toBeVisible();
  expect(screen.queryByText("Image credits")).not.toBeInTheDocument();
  expect(onEditorReady).toHaveBeenCalledTimes(1);
  expect(onChange).not.toHaveBeenCalled();
});
