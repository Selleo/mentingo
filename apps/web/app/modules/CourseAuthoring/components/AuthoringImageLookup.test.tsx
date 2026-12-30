import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { ApiClient } from "~/api/api-client";
import * as assetPreviews from "~/api/queries/useAuthoringAssetPreviewUrls";
import { renderWith } from "~/utils/testUtils";

import * as commons from "../commonsImages";

import {
  AuthoringImageHistory,
  AuthoringImageLookup,
  ImageLookupContext,
  imageNumbers,
  matchingImage,
} from "./AuthoringImageLookup";

import type { CourseContext } from "../courseAuthoring.types";

afterEach(() => {
  vi.restoreAllMocks();
});

const lessonLookups = [
  { lessonId: "lesson" },
  { lessonIds: ["lesson", "outside"] },
  { lessonId: "lesson", inspectPreviewPartId: "changed" },
  { lessonId: "lesson", inspectPreviewPartId: "displayed" },
];

it.each(lessonLookups)(
  "loads only authorized course images without web search %j",
  async (lookup) => {
    const user = userEvent.setup();
    const resource = "00000000-0000-4000-8000-000000000001";
    const course: CourseContext = {
      courseId: "course",
      language: "en",
      title: "Course",
      description: "",
      baselineHash: "base",
      fieldHashes: {},
      chapters: [
        {
          id: "chapter",
          title: "Part one",
          displayOrder: 1,
          baselineHash: "base",
          lessons: [
            {
              id: "lesson",
              title: "Lesson one",
              displayOrder: 1,
              lessonType: "content",
              baselineHash: "base",
            },
          ],
        },
      ],
    };
    const context = vi
      .spyOn(ApiClient.api, "courseAuthoringControllerGetAuthoringCourseContext")
      .mockResolvedValue({
        data: {
          data: {
            chapters: [
              {
                lessons: [
                  {
                    id: "lesson",
                    description: `<img alt="Chloroplast" src="/api/lesson/lesson-resource/${resource}">`,
                  },
                ],
              },
            ],
          },
        },
      } as never);
    const download = vi
      .spyOn(ApiClient.api, "lessonControllerGetLessonResource")
      .mockResolvedValue({ data: new Blob(["pixels"], { type: "image/png" }) } as never);
    const upload = vi.fn().mockResolvedValue("source");
    const previewedImages = {
      current: new Map([
        ["displayed", { lessonId: "lesson", resourceId: resource }],
        ["changed", { lessonId: "lesson", resourceId: "old" }],
      ]),
    };
    renderWith({ withQuery: true }).render(
      <ImageLookupContext.Provider
        value={{ course, web: false, upload, requests: [], sources: [], previewedImages }}
      >
        <AuthoringImageLookup lookup={lookup} disabled={false} requestId="req" submit={vi.fn()} />
      </ImageLookupContext.Provider>,
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    if (!("inspectPreviewPartId" in lookup && lookup.inspectPreviewPartId === "displayed")) {
      const button = await screen.findByRole("button", { name: /Chloroplast/ });
      expect(download).not.toHaveBeenCalled();
      await user.click(button);
    }
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(context).toHaveBeenCalledWith(
      "course",
      { language: "en", lessonIds: ["lesson"] },
      expect.anything(),
    );
    expect(download).toHaveBeenCalledWith(
      resource,
      undefined,
      expect.objectContaining({ format: "blob" }),
    );
    await waitFor(() =>
      expect(upload).toHaveBeenCalledWith(expect.objectContaining({ type: "image/png", size: 6 })),
    );
  },
);

it("never searches externally when web is off, and lets the author skip", async () => {
  const submit = vi.fn();
  const search = vi.spyOn(globalThis, "fetch");
  const user = userEvent.setup();
  renderWith({ withQuery: true }).render(
    <ImageLookupContext.Provider
      value={{
        course: { courseId: "course", language: "en", chapters: [] },
        web: false,
        upload: vi.fn(),
        requests: [],
        sources: [],
      }}
    >
      <AuthoringImageLookup
        lookup={{ query: "photosynthesis" }}
        disabled={false}
        requestId="req"
        submit={submit}
      />
    </ImageLookupContext.Provider>,
  );
  await user.click(screen.getByRole("button"));
  expect(submit).toHaveBeenCalledWith("skip");
  expect(search).not.toHaveBeenCalled();
});

it("only highlights a unique Commons title match", () => {
  expect(matchingImage("plant cell", ["Plant cell.png", "Animal cell.png"])).toBe(0);
  expect(matchingImage("cell", ["Plant cell.png", "Animal cell.png"])).toBe(-1);
  expect(matchingImage("leaf", ["Plant cell.png"])).toBe(-1);
});

it("selects a saved figure without another upload", async () => {
  const submit = vi.fn();
  const upload = vi.fn();
  const user = userEvent.setup();
  vi.spyOn(ApiClient.api, "courseAuthoringControllerPreviewAuthoringAsset").mockResolvedValue({
    data: new Blob(["pixels"], { type: "image/png" }),
  } as never);
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL() {
        return "blob:chart";
      }
      static revokeObjectURL() {}
    },
  );
  try {
    const view = renderWith({ withQuery: true }).render(
      <ImageLookupContext.Provider
        value={{
          course: { courseId: "course", language: "en", chapters: [] },
          sessionId: "session",
          requests: [],
          web: false,
          sources: [],
          upload,
        }}
      >
        <AuthoringImageLookup
          lookup={{ figures: [{ sectionId: "chart", recommended: true, title: "Report.pdf · 2" }] }}
          requestId="req"
          disabled={false}
          submit={submit}
        />
      </ImageLookupContext.Provider>,
    );
    await user.click(await screen.findByRole("button", { name: /Report.pdf/ }));
    expect(submit).toHaveBeenCalledWith("chart");
    expect(upload).not.toHaveBeenCalled();
    view.unmount();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("shows a verified literal query immediately and highlights only an eligible ranked file", async () => {
  const search = vi.spyOn(commons, "searchCommons").mockResolvedValue(
    [11, 12].map((pageid) => ({
      pageid,
      requiresAttribution: false,
      title: "Construction " + pageid,
      artist: "Author",
      license: "CC0",
      link: "",
      source: "https://commons.wikimedia.org/",
      url: "https://upload.wikimedia.org/image.png",
      preview: "https://upload.wikimedia.org/thumb.png",
      sha1: "a".repeat(40),
      size: 1220,
      mime: "image/png" as const,
    })),
  );
  renderWith({ withQuery: true }).render(
    <ImageLookupContext.Provider
      value={{
        course: { courseId: "course", language: "en", chapters: [] },
        requests: [],
        web: true,
        sources: [],
        upload: vi.fn(),
      }}
    >
      <AuthoringImageLookup
        lookup={{ query: "construction sites", literalQuery: true, rankedIds: [99, 12, 11] }}
        requestId="req"
        disabled={false}
        submit={vi.fn()}
        prompt="Choose an image."
      />
    </ImageLookupContext.Provider>,
  );
  const tile = await screen.findByRole("button", { name: /Construction 12/ });
  expect(tile).toHaveClass("ring-2");
  expect(screen.getByRole("button", { name: /Construction 11/ })).not.toHaveClass("ring-2");
  expect(search).toHaveBeenCalledWith("construction sites", expect.anything());
});

it("supports review of a legacy pending search", async () => {
  const submit = vi.fn();
  const search = vi.spyOn(globalThis, "fetch");
  const user = userEvent.setup();
  renderWith({ withQuery: true }).render(
    <ImageLookupContext.Provider
      value={{
        course: { courseId: "course", language: "en", chapters: [] },
        web: true,
        upload: vi.fn(),
        requests: [],
        sources: [],
      }}
    >
      <AuthoringImageLookup
        lookup={{ query: "construction sites", confirmSearch: true }}
        requestId="req"
        disabled={false}
        submit={submit}
      />
    </ImageLookupContext.Provider>,
  );
  expect(screen.getByText("construction sites")).toBeVisible();
  expect(submit).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Search images" }));
  expect(submit).toHaveBeenCalledWith("search");
  expect(search).not.toHaveBeenCalled();
});

it.each(["Web", "Page"] as const)(
  "requires permission before attaching a %s preview",
  async (provider) => {
    const submit = vi.fn();
    const upload = vi.fn().mockResolvedValue("version");
    const download = vi
      .spyOn(ApiClient.api, "courseAuthoringControllerPreviewAuthoringAsset")
      .mockResolvedValue({ data: new Blob(["png"], { type: "image/png" }) } as never);
    const search = vi.spyOn(commons, "searchCommons");
    const user = userEvent.setup();
    vi.spyOn(assetPreviews, "useAuthoringAssetPreviewUrls").mockReturnValue({
      urls: { photo: "blob:preview" },
      failedAssetIds: [],
      loadingAssetIds: [],
      isRetrying: false,
      retryFailedPreviews: vi.fn(),
    });
    const image = {
      assetId: "photo",
      provider,
      landing: "https://example.org/",
      title: "Roof beams",
      digest: "a".repeat(64),
      recommended: true,
    };
    renderWith({ withQuery: true }).render(
      <ImageLookupContext.Provider
        value={{
          course: { courseId: "course", language: "en", chapters: [] },
          sessionId: "session",
          requests: [],
          web: true,
          sources: [],
          upload,
        }}
      >
        <AuthoringImageLookup
          prompt="Choose an image."
          lookup={{ query: image.landing, literalQuery: true, gallery: [image] }}
          disabled={false}
          submit={submit}
          requestId="req"
        />
      </ImageLookupContext.Provider>,
    );
    expect(screen.getByText("Choose an image.")).toBeVisible();
    expect(screen.queryByText("Recommended")).toBeNull();
    expect(screen.queryByText("Preview only")).toBeNull();
    expect(screen.queryByRole("button", { name: "Search images" })).toBeNull();
    expect(screen.queryByRole("button", { name: /similar/i })).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    await user.click(screen.getByRole("button", { name: /Roof beams/ }));
    expect(await screen.findByRole("dialog")).toBeVisible();
    expect(screen.getByRole("link", { name: /example.org/ })).toHaveAttribute(
      "href",
      image.landing,
    );
    expect(search).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(screen.queryByText(/low-resolution preview/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(download).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Roof beams/ }));
    await user.click(await screen.findByRole("button", { name: "I have permission. Use image" }));
    await waitFor(() => expect(upload).toHaveBeenCalledTimes(1));
    expect(download).toHaveBeenCalledWith(
      "course",
      "session",
      "photo",
      { revision: 1 },
      expect.anything(),
    );
    expect(upload).toHaveBeenCalledWith(expect.objectContaining({ name: "Web-preview-photo.png" }));
  },
);

it("accepts only explicit references within this gallery", () => {
  expect(imageNumbers("Use images #3 and #1", 3)).toEqual([3, 1]);
  expect(imageNumbers("użyj 1 i 3", 3)).toEqual([1, 3]);
  expect(imageNumbers("1, 2, 1", 3)).toEqual([1, 2]);
  expect(imageNumbers("use 1 and 4", 3)).toEqual([]);
  expect(imageNumbers("do not use 2", 3)).toEqual([]);
});

it.each(["cards", "chat"])("requires review for multiple files selected via %s", async (via) => {
  const galleryReply: { current: ((instruction: string) => boolean) | null } = { current: null };
  const user = userEvent.setup();
  const submit = vi.fn();
  const upload = vi.fn().mockResolvedValueOnce("second").mockResolvedValueOnce("first");
  vi.spyOn(ApiClient.api, "courseAuthoringControllerPreviewAuthoringAsset").mockResolvedValue({
    data: new Blob(["png"], { type: "image/png" }),
  } as never);
  vi.spyOn(assetPreviews, "useAuthoringAssetPreviewUrls").mockReturnValue({
    urls: { first: "blob:first", second: "blob:second" },
    failedAssetIds: [],
    loadingAssetIds: [],
    isRetrying: false,
    retryFailedPreviews: vi.fn(),
  });
  const gallery = ["first", "second"].map((assetId) => ({
    assetId,
    provider: "Web" as const,
    landing: "https://example.org/",
    title: assetId,
    digest: "a".repeat(64),
    recommended: false,
  }));
  renderWith({ withQuery: true }).render(
    <ImageLookupContext.Provider
      value={{
        course: { courseId: "course", language: "en", chapters: [] },
        sessionId: "session",
        requests: [],
        web: true,
        upload,
        galleryReply,
        sources: gallery.map(({ assetId }) => ({
          id: assetId,
          status: "ready" as const,
          name: assetId,
          selected: true,
          mediaType: "image/png",
          readableSections: null,
          totalSections: null,
          warning: null,
          sections: [],
        })),
      }}
    >
      <AuthoringImageLookup
        lookup={{ query: "roofs", literalQuery: true, gallery }}
        requestId="req"
        disabled={false}
        submit={submit}
      />
    </ImageLookupContext.Provider>,
  );
  const second = await screen.findByRole("button", { name: /second/ });
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button", { name: /Attach/ })).toBeNull();
  if (via === "chat") {
    await waitFor(() => expect(galleryReply.current).toBeTypeOf("function"));
    expect(galleryReply.current?.("Find more examples")).toBe(false);
    act(() => {
      expect(galleryReply.current?.("use 2 and 1")).toBe(true);
    });
  } else {
    await user.click(second);
    await user.click(screen.getByRole("button", { name: /first/ }));
    await user.click(screen.getByRole("button", { name: /Attach \(2\)/ }));
  }
  expect(upload).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: /I verified the rights/ }));
  await waitFor(() => expect(submit).toHaveBeenCalledWith("second,first"));
  expect(submit).toHaveBeenCalledTimes(1);
});

it("keeps closed search results readable without renewing preview or import access", () => {
  const previews = vi.spyOn(assetPreviews, "useAuthoringAssetPreviewUrls").mockReturnValue({
    urls: { photo: "blob:preview" },
    loadingAssetIds: [],
    failedAssetIds: [],
    isRetrying: false,
    retryFailedPreviews: vi.fn(),
  });
  const image = {
    assetId: "photo",
    title: "Studio",
    provider: "Web" as const,
    landing: "https://example.org/studio",
    recommended: false,
    digest: "a".repeat(64),
  };
  renderWith({ withQuery: true }).render(
    <AuthoringImageHistory images={[image, { ...image, assetId: "expired", title: "Other" }]} />,
  );
  expect(previews).toHaveBeenCalledWith(expect.objectContaining({ cacheOnly: true }));
  expect(screen.getByRole("link", { name: /Studio/ }).querySelector("img")?.src).toBe(
    "blob:preview",
  );
  expect(screen.getByRole("link", { name: /Other/ }).getAttribute("href")).toBe(image.landing);
  expect(screen.queryByRole("button")).toBeNull();
});

it("keeps both authorized Commons subjects selectable when no gallery was returned", async () => {
  const user = userEvent.setup();
  const search = vi.spyOn(commons, "searchCommons").mockImplementation(async (term) => {
    const pageid = term === "horizontal" ? 11 : 12;
    return [
      {
        pageid,
        requiresAttribution: false,
        title: "Construction " + pageid,
        artist: "Author",
        license: "CC0",
        link: "",
        source: "https://commons.wikimedia.org/",
        url: "https://upload.wikimedia.org/image.png",
        preview: "https://upload.wikimedia.org/thumb.png",
        sha1: "a".repeat(40),
        size: 1220,
        mime: "image/png" as const,
      },
    ];
  });
  renderWith({ withQuery: true }).render(
    <ImageLookupContext.Provider
      value={{
        course: { courseId: "course", language: "en", chapters: [] },
        requests: [],
        web: true,
        sources: [],
        upload: vi.fn(),
      }}
    >
      <AuthoringImageLookup
        lookup={{
          query: "horizontal",
          literalQuery: true,
          fallbackCommons: true,
          secondSubject: "vertical",
          gallery: [],
        }}
        requestId="req"
        disabled={false}
        submit={vi.fn()}
        prompt="Choose an image."
      />
    </ImageLookupContext.Provider>,
  );
  const first = await screen.findByRole("button", { name: /Construction 11/ });
  const second = screen.getByRole("button", { name: /Construction 12/ });
  expect(search).toHaveBeenCalledWith("horizontal", expect.anything());
  expect(search).toHaveBeenCalledWith("vertical", expect.anything());
  await user.click(first);
  await user.click(second);
  expect(screen.getByRole("button", { name: /\(2\)/ })).toBeEnabled();
});

it("does not announce a search or an empty result while the rest of a supplied gallery loads", () => {
  vi.spyOn(assetPreviews, "useAuthoringAssetPreviewUrls").mockReturnValue({
    urls: { first: "blob:ready" },
    loadingAssetIds: ["second"],
    failedAssetIds: [],
    isRetrying: false,
    retryFailedPreviews: vi.fn(),
  });
  const gallery = ["first", "second"].map((assetId) => ({
    assetId,
    provider: "Web" as const,
    landing: "https://example.org/",
    title: assetId,
    digest: "b".repeat(64),
    recommended: false,
  }));
  renderWith({ withQuery: true }).render(
    <ImageLookupContext.Provider
      value={{
        course: { courseId: "course", language: "en", chapters: [] },
        sessionId: "session",
        requests: [],
        web: true,
        sources: [],
        upload: vi.fn(),
      }}
    >
      <AuthoringImageLookup
        lookup={{ query: "roofs", literalQuery: true, gallery }}
        requestId="req"
        disabled={false}
        submit={vi.fn()}
      />
    </ImageLookupContext.Provider>,
  );
  expect(screen.getByRole("button", { name: /first/ })).toBeEnabled();
  expect(screen.queryByText(/Looking for images|No eligible images/)).toBeNull();
});
