export const SEMANTIC_SEARCH_MODEL = "text-embedding-3-small";
export const SEMANTIC_SEARCH_INDEX_VERSION = 1;
// Fixed by the search_chunks.embedding vector(1536) column; MRL models must be asked for this size.
export const SEMANTIC_SEARCH_EMBEDDING_DIMENSIONS = 1536;
export const SEMANTIC_SEARCH_BATCH_SIZE = 50;
export const SEMANTIC_SEARCH_MAX_EXTRACTED_CHARACTERS = 1_000_000;
export const SEMANTIC_SEARCH_MAX_CHUNKS = 500;
export const SEMANTIC_SEARCH_ENTITY_LIMIT = 50;
export const SEMANTIC_SEARCH_INITIAL_CANDIDATES = 200;
export const SEMANTIC_SEARCH_MAX_CANDIDATE_BATCHES = 4;
export const SEMANTIC_SEARCH_HNSW_EF_SEARCH = 200;
// Provisional precision-first floor (cosine similarity >= 0.55); calibrate against judged queries.
export const SEMANTIC_SEARCH_MAX_DISTANCE = 0.45;
// Spoken passages contain more incidental words than written documents.
export const VIDEO_SEARCH_MAX_DISTANCE = 0.55;
export const VIDEO_PASSAGE_VERSION = 2;
