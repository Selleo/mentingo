import { createHash } from "node:crypto";

import { AiCapability } from "@mentingo/luma-sdk";
import { Injectable } from "@nestjs/common";

import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { QUEUE_NAMES, QueueService } from "src/queue";

import {
  SEMANTIC_SEARCH_BATCH_SIZE,
  SEMANTIC_SEARCH_INDEX_VERSION,
  SEMANTIC_SEARCH_MODEL,
} from "./semantic-search-index.constants";
import { SemanticSearchIndexRepository } from "./semantic-search-index.repository";

import type {
  SemanticSearchIndexJob,
  SemanticSearchReconcileOptions,
} from "./semantic-search-index.types";

@Injectable()
export class SemanticSearchIndexQueueService {
  constructor(
    private readonly semanticSearchIndexRepository: SemanticSearchIndexRepository,
    private readonly queueService: QueueService,
    private readonly aiRuntimeService: AiRuntimeService,
  ) {}

  async reconcile(tenantId: string, options: SemanticSearchReconcileOptions = {}) {
    const limit = Math.min(options.limit ?? SEMANTIC_SEARCH_BATCH_SIZE, 500);
    const includeVideos = await this.aiRuntimeService.isConfiguredFor(
      AiCapability.AiMentorRagEmbeddings,
    );
    if (options.dryRun) {
      return {
        pending: await this.semanticSearchIndexRepository.previewPendingCount(
          limit,
          options.offset ?? 0,
          includeVideos,
        ),
        enqueued: 0,
      };
    }
    await this.semanticSearchIndexRepository.synchronizeResourceDocuments(includeVideos);
    const sources = await this.semanticSearchIndexRepository.findPending(
      limit,
      options.offset ?? 0,
    );
    await this.semanticSearchIndexRepository.cleanupDeleted();
    const queue = this.queueService.getQueue(QUEUE_NAMES.SEMANTIC_SEARCH_INDEX);
    const counts = await queue.getJobCounts("waiting", "active", "delayed");
    let capacity = Math.max(0, 500 - counts.waiting - counts.active - counts.delayed);
    let enqueued = 0;
    for (const source of sources) {
      if (!capacity) break;
      const jobId = createHash("sha256")
        .update(
          JSON.stringify([
            tenantId,
            source.entityType,
            source.entityId,
            source.documentType,
            source.language,
            source.sourceHash,
            source.sourceRevision,
            SEMANTIC_SEARCH_INDEX_VERSION,
            SEMANTIC_SEARCH_MODEL,
          ]),
        )
        .digest("hex");
      const existing = await queue.getJob(jobId);
      if (existing) {
        const state = await existing.getState();
        if (
          state !== "failed" ||
          !existing.finishedOn ||
          Date.now() - existing.finishedOn < 86_400_000
        )
          continue;
        await existing.remove();
      }
      const data: SemanticSearchIndexJob = {
        tenantId,
        entityType: source.entityType,
        entityId: source.entityId,
        documentType: source.documentType,
        language: source.language,
      };
      await this.queueService.enqueue(QUEUE_NAMES.SEMANTIC_SEARCH_INDEX, "index-source", data, {
        jobId,
        attempts: 4,
        backoff: { type: "exponential", delay: 30_000 },
        removeOnComplete: true,
        removeOnFail: { age: 86_400, count: 500 },
      });
      enqueued++;
      capacity--;
    }
    return { pending: sources.length, enqueued };
  }
}
