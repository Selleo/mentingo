import { RagService } from "./rag.service";

import type { AiRuntimeService } from "./ai-runtime.service";
import type { RagRepository } from "../repositories/rag.repository";

it("skips empty lessons and sees material indexed before the next request", async () => {
  const lessonId = "11111111-1111-4111-8111-111111111111";
  const repository = {
    hasIndexedLessonChunks: jest.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true),
    findTopKDocumentChunksWithNeighboursForAiMentorLesson: jest.fn().mockResolvedValue([]),
  };
  const runtime = { createEmbedding: jest.fn().mockResolvedValue([1]) };
  const service = new RagService(
    repository as unknown as RagRepository,
    runtime as unknown as AiRuntimeService,
  );
  await expect(service.getContext("first", lessonId)).resolves.toEqual({ chunks: [] });
  expect(runtime.createEmbedding).not.toHaveBeenCalled();
  expect(repository.findTopKDocumentChunksWithNeighboursForAiMentorLesson).not.toHaveBeenCalled();
  await service.getContext("second", lessonId);
  expect(runtime.createEmbedding).toHaveBeenCalledWith("second");
  expect(repository.findTopKDocumentChunksWithNeighboursForAiMentorLesson).toHaveBeenCalledTimes(1);
});
