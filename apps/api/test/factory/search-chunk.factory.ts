import { faker } from "@faker-js/faker";
import { SUPPORTED_LANGUAGES } from "@repo/shared";
import { sql } from "drizzle-orm";
import { Factory } from "fishery";

import {
  SEARCH_DOCUMENT_TYPES,
  SEARCH_ENTITY_TYPES,
} from "src/global-search/global-search.constants";
import {
  SEMANTIC_SEARCH_EMBEDDING_DIMENSIONS,
  SEMANTIC_SEARCH_INDEX_VERSION,
  SEMANTIC_SEARCH_MODEL,
} from "src/global-search/semantic-search-index.constants";
import { searchChunks } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg } from "src/common";

export type SearchChunkTest = Omit<
  InferInsertModel<typeof searchChunks>,
  "tenantId" | "searchVector" | "sourceHash"
>;

/** A unit vector; chunks and queries that use it are a perfect semantic match. */
export const MATCHING_EMBEDDING = Array.from(
  { length: SEMANTIC_SEARCH_EMBEDDING_DIMENSIONS },
  (_, dimension) => (dimension === 0 ? 1 : 0),
);

/** Seeds an embedded chunk of a search document with the same content, as the indexing job does. */
export const createSearchChunkFactory = (db: DatabasePg) =>
  Factory.define<SearchChunkTest, never, InferSelectModel<typeof searchChunks>>(({ onCreate }) => {
    onCreate(async (chunk) => {
      const [inserted] = await db
        .insert(searchChunks)
        .values({
          ...chunk,
          searchVector: sql`to_tsvector('simple', ${chunk.content})`,
          sourceHash: sql`md5(${chunk.content})`,
        })
        .returning();

      return inserted;
    });

    return {
      id: faker.string.uuid(),
      entityType: SEARCH_ENTITY_TYPES.LESSON,
      entityId: "",
      documentType: SEARCH_DOCUMENT_TYPES.TITLE,
      language: SUPPORTED_LANGUAGES.EN,
      chunkIndex: 0,
      content: "",
      embedding: MATCHING_EMBEDDING,
      embeddingModel: SEMANTIC_SEARCH_MODEL,
      indexVersion: SEMANTIC_SEARCH_INDEX_VERSION,
    };
  });
