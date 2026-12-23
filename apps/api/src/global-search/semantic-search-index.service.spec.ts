import { SEARCH_FILE_TYPES_MAP } from "src/ingestion/ingestion.config";

import { SEARCH_ENTITY_TYPES } from "./global-search.constants";
import { SemanticSearchIndexService } from "./semantic-search-index.service";

const source = {
  entityType: "articles",
  entityId: "entity",
  documentType: "content",
  language: "en",
  content: "The expenses policy permits filing a claim within thirty days.",
  sourceHash: "hash",
  sourceRevision: "",
  metadata: {},
  resourceReference: null,
  resourceContentType: null,
};

const qwen = { model: "Qwen/Qwen3-Embedding-4B" };

describe("semantic search indexing", () => {
  function setup(configured = false) {
    const repository = {
      findSource: jest.fn().mockResolvedValue(source),
      deleteSource: jest.fn(),
      replace: jest.fn().mockResolvedValue(true),
    };
    const embedding = {
      embedTexts: jest
        .fn()
        .mockResolvedValue({ embeddings: [Array(1536).fill(0.2)], identity: qwen }),
    };
    const s3 = { getFileContent: jest.fn(), getFileSize: jest.fn(), getFileBuffer: jest.fn() };
    const extraction = { extractSearchText: jest.fn() };
    const service = new SemanticSearchIndexService(
      repository as never,
      embedding as never,
      s3 as never,
      extraction as never,
      { isConfiguredFor: jest.fn().mockResolvedValue(configured) } as never,
    );
    return { service, repository, embedding, s3, extraction };
  }

  it("indexes video passages with the standard embedding model and preserves its identity", async () => {
    const { service, repository, embedding, s3 } = setup(true);
    repository.findSource.mockResolvedValue({
      ...source,
      resourceContentType: "video/mp4",
      videoRevision: "revision",
      metadata: { resourceId: "recording" },
    });
    s3.getFileContent.mockResolvedValue(
      JSON.stringify({ segments: [{ startMs: 0, text: "Hello" }] }),
    );
    await service.process({ ...source, tenantId: "tenant" } as never);
    expect(embedding.embedTexts).toHaveBeenCalledWith(["Hello"]);
    expect(repository.replace).toHaveBeenCalledWith(
      expect.anything(),
      ["Hello"],
      expect.any(Array),
      qwen,
    );
  });

  it("skips imported captions without an embedding provider", async () => {
    const { service, repository, embedding } = setup();
    repository.findSource.mockResolvedValue({
      ...source,
      resourceContentType: "video/mp4",
      videoRevision: "revision",
      metadata: { resourceId: "recording" },
    });
    await service.process({ ...source, tenantId: "disabled-fixture" } as never);
    expect(embedding.embedTexts).not.toHaveBeenCalled();
    expect(repository.replace).not.toHaveBeenCalled();
  });

  it.each(Object.values(SEARCH_FILE_TYPES_MAP))(
    "extracts supported attachment %s before embedding",
    async (mimetype) => {
      const { service, repository, s3, extraction, embedding } = setup();
      repository.findSource.mockResolvedValue({
        ...source,
        resourceReference: "tenant/file",
        resourceContentType: mimetype,
      } as never);
      const buffer = Buffer.from("attachment");
      s3.getFileSize.mockResolvedValue(buffer.length);
      s3.getFileBuffer.mockResolvedValue(buffer);
      extraction.extractSearchText.mockResolvedValue([
        { pageContent: "Searchable attachment text" },
      ]);
      await service.process({ ...source, tenantId: "tenant" } as never);
      expect(extraction.extractSearchText).toHaveBeenCalledWith({ buffer, mimetype });
      expect(embedding.embedTexts).toHaveBeenCalledWith([
        expect.stringContaining("Searchable attachment text"),
      ]);
    },
  );

  it("does not replace searchable chunks when the provider fails", async () => {
    const { service, repository, embedding } = setup();
    embedding.embedTexts.mockRejectedValue(new Error("provider unavailable"));
    await expect(service.process({ ...source, tenantId: "tenant" } as never)).rejects.toThrow(
      "provider unavailable",
    );
    expect(repository.replace).not.toHaveBeenCalled();
  });

  it("stores the revision read at execution with the model that produced its vectors", async () => {
    const { service, repository, embedding } = setup();
    await service.process({ ...source, tenantId: "tenant" } as never);
    expect(repository.replace).toHaveBeenCalledWith(
      source,
      [source.content],
      [Array(1536).fill(0.2)],
      qwen,
    );
    expect(embedding.embedTexts).toHaveBeenCalledWith([source.content]);
  });

  it("never stores one source in two embedding spaces after a mid-source fallback", async () => {
    const { service, repository, embedding } = setup();
    repository.findSource.mockResolvedValue({
      ...source,
      content: Array.from({ length: 5000 }, (_, index) => `Policy sentence ${index}.`).join(" "),
    });
    embedding.embedTexts.mockImplementation(async (texts: string[]) => ({
      embeddings: texts.map(() => Array(1536).fill(0.2)),
      identity:
        embedding.embedTexts.mock.calls.length === 1 ? qwen : { model: "text-embedding-3-small" },
    }));

    await expect(service.process({ ...source, tenantId: "tenant" } as never)).rejects.toThrow(
      "Semantic search embedding model changed while indexing a source",
    );
    expect(repository.replace).not.toHaveBeenCalled();
  });

  it("cleans up deleted sources without embedding", async () => {
    const { service, repository, embedding } = setup();
    repository.findSource.mockResolvedValue(undefined);
    await service.process({ ...source, tenantId: "tenant" } as never);
    expect(repository.deleteSource).toHaveBeenCalled();
    expect(embedding.embedTexts).not.toHaveBeenCalled();
  });

  it.each([SEARCH_ENTITY_TYPES.LESSON, SEARCH_ENTITY_TYPES.ARTICLE, SEARCH_ENTITY_TYPES.NEWS])(
    "extracts %s file contents and bounds file size",
    async (entityType) => {
      const { service, repository, s3, extraction, embedding } = setup();
      repository.findSource.mockResolvedValue({
        ...source,
        entityType,
        resourceReference: "tenant/file.pdf",
        resourceContentType: "application/pdf",
      } as never);
      s3.getFileSize.mockResolvedValue(100);
      s3.getFileBuffer.mockResolvedValue(Buffer.from("pdf"));
      extraction.extractSearchText.mockResolvedValue([
        { pageContent: "Hidden paragraph inside attachment" },
      ]);
      await service.process({ ...source, tenantId: "tenant" } as never);
      expect(embedding.embedTexts).toHaveBeenCalledWith([
        expect.stringContaining("Hidden paragraph inside attachment"),
      ]);
      s3.getFileSize.mockResolvedValue(20 * 1024 * 1024);
      await expect(service.process({ ...source, tenantId: "tenant" } as never)).rejects.toThrow(
        "size limit",
      );
    },
  );
});
