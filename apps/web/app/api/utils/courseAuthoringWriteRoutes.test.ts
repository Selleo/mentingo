import { isCourseAuthoringWrite } from "./courseAuthoringWriteRoutes";

import type { InternalAxiosRequestConfig } from "axios";

const LESSON_ID = "0f6c1e4b-1c7a-4c59-9d43-2f1a8f6b3e21";
const COURSE_ID = "2b0e8a4e-5f43-4d0c-9f1e-6c1d1b7a0f10";

const request = (method: string, url: string) => ({ method, url }) as InternalAxiosRequestConfig;

describe("isCourseAuthoringWrite", () => {
  it.each([
    ["patch", "/api/chapter"],
    ["post", "/api/chapter/beta-create-chapter"],
    ["delete", "/api/lesson"],
    ["patch", "/api/lesson/beta-update-lesson/quiz"],
    ["patch", `/api/lesson/update-lesson/embed/${LESSON_ID}`],
    ["put", `/api/lesson/${LESSON_ID}/ai-judge-configuration`],
    ["patch", `/api/lesson/${LESSON_ID}/ai-mentor-configuration/translations/en`],
    ["post", "/api/lesson/upload-files-to-lesson"],
    ["post", "/api/resource-library/assets/asset-id/link"],
    ["post", `/api/course/beta-create-language/${COURSE_ID}`],
    ["post", `/api/course/${COURSE_ID}/translation-job`],
  ])("sends %s %s to the draft", (method, url) => {
    expect(isCourseAuthoringWrite(request(method, url))).toBe(true);
  });

  it.each([
    ["get", "/api/chapter"],
    ["post", "/api/lesson/evaluation-quiz"],
    ["post", "/api/lesson/quiz-attempt/start"],
    ["put", "/api/lesson/quiz-attempt/draft"],
    ["delete", "/api/lesson/delete-student-quiz-answers"],
    ["post", `/api/course/${COURSE_ID}/versions/draft`],
    ["post", "/api/course/enroll-courses"],
    ["post", "/api/announcements"],
  ])("leaves %s %s alone", (method, url) => {
    expect(isCourseAuthoringWrite(request(method, url))).toBe(false);
  });
});
