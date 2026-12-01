import { BadRequestException } from "@nestjs/common";

import { QUESTION_TYPE } from "src/questions/schema/question.types";

import { resolveMcpQuizQuestionImages } from "./mcp-quiz-question-images";

import type { CurrentUserType } from "src/common/types/current-user.type";
import type { QuizAuthoringService } from "src/quiz/services/quiz-authoring.service";
import type { QuestionImageResourceRow } from "src/quiz/types/quiz-authoring.types";

const ACTOR = { userId: "11111111-1111-4111-8111-111111111111" } as CurrentUserType;
const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const RESOURCE_ID = "33333333-3333-4333-8333-333333333333";

const imageResource = (overrides: Partial<QuestionImageResourceRow> = {}) => ({
  id: RESOURCE_ID,
  reference: "tenant/lesson/lesson-content/question.png",
  contentType: "image/png",
  uploadedBy: ACTOR.userId,
  archived: false,
  ...overrides,
});

const quizAuthoringServiceWith = (resources: QuestionImageResourceRow[]) =>
  ({
    getQuestionImageResources: jest.fn().mockResolvedValue(resources),
  }) as unknown as QuizAuthoringService;

const photoQuestion = (photoResourceId?: string | null) => ({
  type: QUESTION_TYPE.PHOTO_QUESTION_SINGLE_CHOICE,
  title: "Which colour?",
  photoResourceId,
});

describe("resolveMcpQuizQuestionImages", () => {
  it("replaces an own uploaded image resource ID with its stored reference", async () => {
    const questions = await resolveMcpQuizQuestionImages(
      quizAuthoringServiceWith([imageResource()]),
      [photoQuestion(RESOURCE_ID), { type: QUESTION_TYPE.SINGLE_CHOICE, title: "No image" }],
      ACTOR,
    );

    expect(questions).toEqual([
      {
        type: QUESTION_TYPE.PHOTO_QUESTION_SINGLE_CHOICE,
        title: "Which colour?",
        photoS3Key: "tenant/lesson/lesson-content/question.png",
      },
      { type: QUESTION_TYPE.SINGLE_CHOICE, title: "No image", photoS3Key: null },
    ]);
  });

  it("keeps an image already attached to the quiz even when another user uploaded it", async () => {
    const questions = await resolveMcpQuizQuestionImages(
      quizAuthoringServiceWith([imageResource({ uploadedBy: OTHER_USER_ID })]),
      [photoQuestion(RESOURCE_ID)],
      ACTOR,
      new Set([RESOURCE_ID]),
    );

    expect(questions[0].photoS3Key).toBe("tenant/lesson/lesson-content/question.png");
  });

  it.each([
    { case: "missing", resources: [] },
    { case: "uploaded by another user", resources: [imageResource({ uploadedBy: OTHER_USER_ID })] },
    { case: "archived", resources: [imageResource({ archived: true })] },
    { case: "not an image", resources: [imageResource({ contentType: "application/pdf" })] },
  ])("rejects a $case resource", async ({ resources }) => {
    await expect(
      resolveMcpQuizQuestionImages(
        quizAuthoringServiceWith(resources),
        [photoQuestion(RESOURCE_ID)],
        ACTOR,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([{ photoResourceId: undefined }, { photoResourceId: null }])(
    "requires an image for photo questions when photoResourceId is $photoResourceId",
    async ({ photoResourceId }) => {
      await expect(
        resolveMcpQuizQuestionImages(
          quizAuthoringServiceWith([]),
          [photoQuestion(photoResourceId)],
          ACTOR,
        ),
      ).rejects.toThrow('Photo question "Which colour?" needs a photoResourceId image');
    },
  );
});
