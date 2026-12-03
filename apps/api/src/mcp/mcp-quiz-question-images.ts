import { BadRequestException } from "@nestjs/common";

import { QUESTION_TYPE, type QuestionType } from "src/questions/schema/question.types";

import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { QuizAuthoringService } from "src/quiz/services/quiz-authoring.service";

type McpQuizQuestionImageInput = {
  type: QuestionType;
  title: string;
  photoResourceId?: UUIDType | null;
};

type QuizQuestionWithStoredImage = { id?: UUIDType; photoS3Key?: string | null };

const PHOTO_QUESTION_TYPES: ReadonlySet<QuestionType> = new Set([
  QUESTION_TYPE.PHOTO_QUESTION_SINGLE_CHOICE,
  QUESTION_TYPE.PHOTO_QUESTION_MULTIPLE_CHOICE,
]);

/**
 * Turns MCP question image resource IDs into the stored image references the quiz authoring flow
 * links as prompt images. A resource is accepted only if it is an active image of the caller's
 * tenant that the caller uploaded, or one already attached to the quiz being edited. Photo
 * questions need an image, as in the quiz editor.
 */
export async function resolveMcpQuizQuestionImages<Question extends McpQuizQuestionImageInput>(
  quizAuthoringService: QuizAuthoringService,
  questions: Question[],
  actor: CurrentUserType,
  attachedResourceIds: ReadonlySet<UUIDType> = new Set(),
): Promise<Array<Omit<Question, "photoResourceId"> & { photoS3Key: string | null }>> {
  const photoQuestionWithoutImage = questions.find(
    ({ type, photoResourceId }) => PHOTO_QUESTION_TYPES.has(type) && !photoResourceId,
  );
  if (photoQuestionWithoutImage)
    throw new BadRequestException(
      `Photo question "${photoQuestionWithoutImage.title}" needs a photoResourceId image`,
    );

  const requestedResourceIds = [
    ...new Set(
      questions.flatMap(({ photoResourceId }) => (photoResourceId ? [photoResourceId] : [])),
    ),
  ];
  const resources = await quizAuthoringService.getQuestionImageResources(requestedResourceIds);
  const imageReferences = new Map(
    resources
      .filter(
        (resource) =>
          !resource.archived &&
          resource.contentType.toLowerCase().startsWith("image/") &&
          (attachedResourceIds.has(resource.id) || resource.uploadedBy === actor.userId),
      )
      .map((resource) => [resource.id, resource.reference]),
  );

  const unusableResourceId = requestedResourceIds.find(
    (resourceId) => !imageReferences.has(resourceId),
  );
  if (unusableResourceId)
    throw new BadRequestException(
      `Question image ${unusableResourceId} must be an image uploaded with request_quiz_question_image_upload or already attached to this quiz`,
    );

  return questions.map(({ photoResourceId, ...question }) => ({
    ...question,
    photoS3Key: photoResourceId ? (imageReferences.get(photoResourceId) ?? null) : null,
  }));
}

/** Lists the image resource IDs currently attached to the quiz questions. */
export async function findAttachedQuizQuestionImageResourceIds(
  quizAuthoringService: QuizAuthoringService,
  questions: QuizQuestionWithStoredImage[] | undefined,
): Promise<Set<UUIDType>> {
  const promptImages = await quizAuthoringService.getQuestionPromptImages(
    (questions ?? []).flatMap(({ id }) => (id ? [id] : [])),
  );
  return new Set(promptImages.map(({ resourceId }) => resourceId));
}

/** Replaces stored image references with the resource IDs MCP clients pass back on update. */
export async function withMcpQuizQuestionImageResourceIds<
  Question extends QuizQuestionWithStoredImage,
>(
  quizAuthoringService: QuizAuthoringService,
  questions: Question[],
): Promise<Array<Omit<Question, "photoS3Key"> & { photoResourceId: UUIDType | null }>> {
  const promptImages = await quizAuthoringService.getQuestionPromptImages(
    questions.flatMap(({ id }) => (id ? [id] : [])),
  );
  const resourceIdsByQuestion = new Map(
    promptImages.map(({ questionId, resourceId }) => [questionId, resourceId]),
  );

  return questions.map(({ photoS3Key: _storedReference, ...question }) => ({
    ...question,
    photoResourceId: question.id ? (resourceIdsByQuestion.get(question.id) ?? null) : null,
  }));
}
