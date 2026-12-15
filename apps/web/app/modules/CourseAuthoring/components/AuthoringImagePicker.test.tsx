import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { ApiClient } from "~/api/api-client";
import { renderWith } from "~/utils/testUtils";

import { AuthoringImagePicker } from "./AuthoringImagePicker";

import type { CourseContext } from "../courseAuthoring.types";

afterEach(() => {
  vi.restoreAllMocks();
});

it("loads only the chosen lesson and attaches its authorized pixels without web search", async () => {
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
  renderWith().render(
    <AuthoringImagePicker
      course={course}
      disabled={false}
      web={false}
      back={vi.fn()}
      upload={upload}
    />,
  );
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(context).not.toHaveBeenCalled();
  await user.selectOptions(screen.getByRole("combobox"), "lesson");
  await user.click(await screen.findByRole("button", { name: /Chloroplast/ }));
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
});
