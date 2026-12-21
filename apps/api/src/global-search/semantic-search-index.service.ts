import { Injectable } from "@nestjs/common";
import { MAX_INGESTION_FILE_SIZE_BYTES } from "@repo/shared";

import { resolveOpenAIKey } from "src/env/openai-api-key";
import { EnvService } from "src/env/services/env.service";
import { transcriptKey } from "src/file/transcripts/transcript.utils";
import { SEARCH_EXTRACTABLE_FILE_TYPES } from "src/ingestion/ingestion.config";
import { ChunkService } from "src/ingestion/services/chunk.service";
import { S3Service } from "src/s3/s3.service";

import { chunkSearchText, normalizeSearchText } from "./semantic-search-index.chunking";
import { SemanticSearchEmbeddingService } from "./semantic-search-index.embedding.service";
import { SemanticSearchIndexRepository } from "./semantic-search-index.repository";
import { videoPassages } from "./video-passages";

import type {
  SemanticSearchEmbeddingIdentity,
  SemanticSearchIndexJob,
} from "./semantic-search-index.types";

@Injectable()
export class SemanticSearchIndexService {
  constructor(
    private readonly semanticSearchIndexRepository: SemanticSearchIndexRepository,
    private readonly semanticSearchEmbeddingService: SemanticSearchEmbeddingService,
    private readonly s3Service: S3Service,
    private readonly chunkService: ChunkService,
    private readonly envService: EnvService,
  ) {}

  async process(data: SemanticSearchIndexJob) {
    const source = await this.semanticSearchIndexRepository.findSource(data);
    if (!source) {
      await this.semanticSearchIndexRepository.deleteSource(data);
      return;
    }
    let text = normalizeSearchText(source.content);
    if (
      source.resourceReference &&
      source.resourceContentType &&
      SEARCH_EXTRACTABLE_FILE_TYPES.includes(source.resourceContentType)
    ) {
      const size = await this.s3Service.getFileSize(source.resourceReference);
      if (size > MAX_INGESTION_FILE_SIZE_BYTES)
        throw new Error("Search attachment exceeds the extraction size limit");
      const buffer = await this.s3Service.getFileBuffer(source.resourceReference);
      if (buffer.length > MAX_INGESTION_FILE_SIZE_BYTES)
        throw new Error("Search attachment exceeds the extraction size limit");
      const pages = await this.chunkService.extractSearchText({
        buffer,
        mimetype: source.resourceContentType,
      } as Express.Multer.File);
      text = [source.content, ...pages.map((page) => page.pageContent)].join("\n\n");
    }
    let chunks = chunkSearchText(text);
    if (source.resourceContentType?.startsWith("video/")) {
      if (!(await resolveOpenAIKey(this.envService))) return;
      if (!source.videoRevision || typeof source.metadata.resourceId !== "string") return;
      const key = transcriptKey({
        tenantId: data.tenantId,
        resourceId: source.metadata.resourceId,
        revision: source.videoRevision,
      });
      const passages = videoPassages(JSON.parse(await this.s3Service.getFileContent(key)));
      chunks = passages.map((passage) => passage.content);
      source.videoCues = passages.map((passage) => passage.cues);
    }
    if (!chunks.length) return;
    const vectors: number[][] = [];
    let identity: SemanticSearchEmbeddingIdentity | undefined;
    for (let offset = 0; offset < chunks.length; offset += 32) {
      const values = chunks.slice(offset, offset + 32);
      const batch = source.videoCues
        ? await this.semanticSearchEmbeddingService.embedTexts(values, undefined, "video")
        : await this.semanticSearchEmbeddingService.embedTexts(values);
      // A mid-source fallback would store one source in two spaces; the job retries instead.
      if (identity && identity.model !== batch.identity.model) {
        throw new Error("Semantic search embedding model changed while indexing a source");
      }
      identity = batch.identity;
      vectors.push(...batch.embeddings);
    }
    if (!identity) return;
    await this.semanticSearchIndexRepository.replace(source, chunks, vectors, identity);
  }
}
