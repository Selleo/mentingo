import { BadRequestException } from "@nestjs/common";
import { SYSTEM_ROLE_SLUGS } from "@repo/shared";
import { eq } from "drizzle-orm";
import { match } from "ts-pattern";

import { DOCUMENT_STATUS } from "src/ingestion/ingestion.constants";
import { DocumentService } from "src/ingestion/services/document.service";
import { IngestionProcessingService } from "src/ingestion/services/ingestion-processing.service";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";
import { documents } from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import {
  calculateUploadChecksum,
  createFakeEmbedding,
  createIngestionHelpers,
  createMulterFile,
  createTextUploadFixture,
  readEmbeddedContents,
  resetEmbeddingProvider,
  spyOnEmbeddingProvider,
} from "../../../test/helpers/ingestion";
import { truncateAllTables } from "../../../test/helpers/test-helpers";
import { PDF_UPLOAD_FIXTURE } from "../../../test/helpers/upload-fixtures";

import {
  AFTER_STAGING_CLEANUP_CUTOFF,
  BEFORE_STAGING_CLEANUP_CUTOFF,
  KEPT_STAGING_DOCUMENTS,
  KEPT_STAGING_DOCUMENT_CASES,
  PREPARATION_CASES,
  PREPARATION_FAILURES,
  PREPARATION_FAILURE_CASES,
  PREPARATION_KINDS,
  PREPARED_TEXT_CONTENT,
  STAGING_CLEANUP_CUTOFF,
} from "./ingestion-authoring-preparation.scenarios";

import type {
  KeptStagingDocument,
  PreparationFailure,
  PreparationKind,
} from "./ingestion-authoring-preparation.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { EmbeddingProviderSpy } from "test/helpers/ingestion";

const AUTHORING_MATERIAL_FIXTURE = createTextUploadFixture(
  "conveyor-lockout.txt",
  PREPARED_TEXT_CONTENT,
);

describe("Course authoring document preparation (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let defaultTenantId: UUIDType;
  let runAsTenant: <T>(tenantId: UUIDType, fn: () => Promise<T>) => Promise<T>;
  let helpers: ReturnType<typeof createIngestionHelpers>;
  let embeddingProvider: EmbeddingProviderSpy;
  let ingestionProcessingService: IngestionProcessingService;
  let documentService: DocumentService;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    defaultTenantId = e2e.defaultTenantId;
    runAsTenant = e2e.runAsTenant;
    helpers = createIngestionHelpers({ app, db, dbAdmin, defaultTenantId, runAsTenant });
    embeddingProvider = spyOnEmbeddingProvider(app);
    ingestionProcessingService = app.get(IngestionProcessingService);
    documentService = app.get(DocumentService);
  });

  afterAll(async () => {
    embeddingProvider.mockRestore();
    await app.close();
  });

  const runInTenant = <T>(fn: () => Promise<T>) => runAsTenant(defaultTenantId, fn);

  const truncateIngestionState = () => runInTenant(() => truncateAllTables(dbAdmin, db));

  beforeEach(async () => {
    await truncateIngestionState();
    resetEmbeddingProvider(embeddingProvider);
  });

  afterEach(async () => {
    await truncateIngestionState();
  });

  const prepareDocument = (kind: PreparationKind, file: Express.Multer.File) =>
    runInTenant(() =>
      match(kind)
        .with(PREPARATION_KINDS.COURSE_MATERIAL, () =>
          ingestionProcessingService.prepareUnassignedDocument(file),
        )
        .with(PREPARATION_KINDS.MENTOR_CONTEXT, () =>
          ingestionProcessingService.prepareUnassignedMentorContextDocument(file),
        )
        .exhaustive(),
    );

  const arrangeAiMentorLesson = async () => {
    const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

    return helpers.arrangeAiMentorLesson(author.id);
  };

  const preparedDocument = (documentId: UUIDType, metadata: Record<string, unknown>) => ({
    id: documentId,
    tenantId: defaultTenantId,
    fileName: AUTHORING_MATERIAL_FIXTURE.filename,
    contentType: AUTHORING_MATERIAL_FIXTURE.contentType,
    byteSize: AUTHORING_MATERIAL_FIXTURE.body.length,
    status: DOCUMENT_STATUS.READY,
    errorMessage: null,
    metadata,
    chunks: [
      {
        chunkIndex: 0,
        content: PREPARED_TEXT_CONTENT,
        embedding: createFakeEmbedding(PREPARED_TEXT_CONTENT),
      },
    ],
    aiMentorLessonIds: [],
  });

  describe("preparing files before a course is applied", () => {
    it.each(PREPARATION_CASES)(
      "stores $kind as embedded staging material that no lesson uses yet",
      async ({ kind, expectedMetadata }) => {
        const documentId = await prepareDocument(
          kind,
          createMulterFile(AUTHORING_MATERIAL_FIXTURE),
        );

        expect(await helpers.findStoredDocuments()).toEqual([
          preparedDocument(documentId, expectedMetadata),
        ]);
      },
    );

    it("reuses a ready document without embedding it again", async () => {
      const readyDocument = await helpers.arrangeDocument({
        document: {
          fileName: AUTHORING_MATERIAL_FIXTURE.filename,
          checksum: calculateUploadChecksum(AUTHORING_MATERIAL_FIXTURE),
        },
      });

      const documentId = await prepareDocument(
        PREPARATION_KINDS.MENTOR_CONTEXT,
        createMulterFile(AUTHORING_MATERIAL_FIXTURE),
      );

      expect(documentId).toBe(readyDocument.id);
      expect((await helpers.findStoredDocuments()).map((document) => document.id)).toEqual([
        readyDocument.id,
      ]);
      expect(embeddingProvider).not.toHaveBeenCalled();
    });

    it("replaces an unassigned failed document with freshly embedded material", async () => {
      const failedDocument = await helpers.arrangeDocument({
        document: {
          fileName: AUTHORING_MATERIAL_FIXTURE.filename,
          checksum: calculateUploadChecksum(AUTHORING_MATERIAL_FIXTURE),
          status: DOCUMENT_STATUS.FAILED,
          errorMessage: "Embedding provider unavailable",
        },
      });

      const documentId = await prepareDocument(
        PREPARATION_KINDS.COURSE_MATERIAL,
        createMulterFile(AUTHORING_MATERIAL_FIXTURE),
      );

      expect(documentId).not.toBe(failedDocument.id);
      expect(await helpers.findStoredDocuments()).toEqual([
        preparedDocument(documentId, { courseAuthoringStaging: true }),
      ]);
      expect(readEmbeddedContents(embeddingProvider)).toEqual([PREPARED_TEXT_CONTENT]);
    });

    it("refuses to replace an unready document that a lesson already uses", async () => {
      const { aiMentorLessonId } = await arrangeAiMentorLesson();
      await helpers.arrangeDocument({
        linkedAiMentorLessonIds: [aiMentorLessonId],
        document: {
          fileName: AUTHORING_MATERIAL_FIXTURE.filename,
          checksum: calculateUploadChecksum(AUTHORING_MATERIAL_FIXTURE),
          status: DOCUMENT_STATUS.PROCESSING,
        },
      });
      const documentsBeforePreparation = await helpers.findStoredDocuments();

      await expect(
        prepareDocument(
          PREPARATION_KINDS.COURSE_MATERIAL,
          createMulterFile(AUTHORING_MATERIAL_FIXTURE),
        ),
      ).rejects.toThrow("ingestion.error.documentAlreadyAssigned");

      expect(await helpers.findStoredDocuments()).toEqual(documentsBeforePreparation);
    });

    it.each([
      { code: "insufficient_quota", wrapped: true, kind: PREPARATION_KINDS.MENTOR_CONTEXT },
      { code: "billing_hard_limit_reached", wrapped: false, kind: PREPARATION_KINDS.COURSE_MATERIAL },
    ])("stops authoring on $code without saving $kind", async ({ code, wrapped, kind }) => {
      const failure = Object.assign(new Error("private provider details"), {
        name: "AI_APICallError",
        data: { error: { code } },
      });
      const retryError = Object.assign(new Error(), { name: "AI_RetryError", lastError: failure });
      embeddingProvider.mockRejectedValueOnce(wrapped ? retryError : failure);

      const preparation = prepareDocument(kind, createMulterFile(AUTHORING_MATERIAL_FIXTURE));
      await expect(preparation).rejects.toBeInstanceOf(BadRequestException);
      await expect(preparation).rejects.toThrow(
        "courseAuthoring.errors.mentorEmbeddingQuotaExceeded",
      );
      expect(await helpers.findStoredDocuments()).toEqual([]);
    });

    it("keeps a transient 429 retryable even if its message mentions quota", async () => {
      const failure = Object.assign(new Error("insufficient_quota"), {
        name: "AI_APICallError",
        statusCode: 429,
        data: { error: { code: "rate_limit_exceeded" } },
      });
      embeddingProvider.mockRejectedValueOnce(failure);

      const file = createMulterFile(AUTHORING_MATERIAL_FIXTURE);
      await expect(prepareDocument(PREPARATION_KINDS.MENTOR_CONTEXT, file)).rejects.toBe(failure);
      expect(await helpers.findStoredDocuments()).toEqual([]);
    });

    it.each(PREPARATION_FAILURE_CASES)(
      "rejects $failure without storing a document",
      async ({ failure, expectedError }) => {
        const file = match<PreparationFailure>(failure)
          .with(PREPARATION_FAILURES.NO_EXTRACTABLE_TEXT, () =>
            createMulterFile(PDF_UPLOAD_FIXTURE),
          )
          .with(PREPARATION_FAILURES.INCOMPLETE_EMBEDDINGS, () => {
            embeddingProvider.mockResolvedValue([]);

            return createMulterFile(AUTHORING_MATERIAL_FIXTURE);
          })
          .exhaustive();

        await expect(prepareDocument(PREPARATION_KINDS.COURSE_MATERIAL, file)).rejects.toThrow(
          expectedError,
        );

        expect(await helpers.findStoredDocuments()).toEqual([]);
      },
    );
  });

  describe("replacing the generated AI mentor context of a lesson", () => {
    it("links the newly generated context while keeping manually uploaded files", async () => {
      const { aiMentorLessonId } = await arrangeAiMentorLesson();
      const manualDocument = await helpers.arrangeDocument({
        linkedAiMentorLessonIds: [aiMentorLessonId],
      });
      const contextDocumentId = await prepareDocument(
        PREPARATION_KINDS.MENTOR_CONTEXT,
        createMulterFile(AUTHORING_MATERIAL_FIXTURE),
      );

      await runInTenant(() =>
        documentService.replaceCourseAuthoringMentorContext(
          [contextDocumentId],
          aiMentorLessonId,
          defaultTenantId,
        ),
      );

      const storedDocuments = await helpers.findStoredDocuments();
      expect(storedDocuments).toHaveLength(2);
      expect(storedDocuments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: manualDocument.id,
            aiMentorLessonIds: [aiMentorLessonId],
          }),
          expect.objectContaining({
            id: contextDocumentId,
            aiMentorLessonIds: [aiMentorLessonId],
          }),
        ]),
      );
    });
  });

  describe("cleaning up expired staging material", () => {
    const arrangeStagingMaterial = async (createdAt: string) => {
      const documentId = await prepareDocument(
        PREPARATION_KINDS.COURSE_MATERIAL,
        createMulterFile(AUTHORING_MATERIAL_FIXTURE),
      );
      await dbAdmin.update(documents).set({ createdAt }).where(eq(documents.id, documentId));

      return documentId;
    };

    const arrangeKeptDocument = (keptDocument: KeptStagingDocument) =>
      match(keptDocument)
        .with(KEPT_STAGING_DOCUMENTS.RECENT_UNASSIGNED, () =>
          arrangeStagingMaterial(AFTER_STAGING_CLEANUP_CUTOFF),
        )
        .with(KEPT_STAGING_DOCUMENTS.EXPIRED_ASSIGNED, async () => {
          const { aiMentorLessonId } = await arrangeAiMentorLesson();
          const documentId = await arrangeStagingMaterial(BEFORE_STAGING_CLEANUP_CUTOFF);
          await runInTenant(() =>
            documentService.assignDocumentToAiMentorLesson(documentId, aiMentorLessonId),
          );

          return documentId;
        })
        .with(KEPT_STAGING_DOCUMENTS.EXPIRED_MANUAL_UPLOAD, async () => {
          const manualDocument = await helpers.arrangeDocument({
            document: { createdAt: BEFORE_STAGING_CLEANUP_CUTOFF },
          });

          return manualDocument.id;
        })
        .exhaustive();

    it.each(KEPT_STAGING_DOCUMENT_CASES)("keeps $document", async ({ document }) => {
      const keptDocumentId = await arrangeKeptDocument(document);

      await runInTenant(() =>
        ingestionProcessingService.cleanExpiredAuthoringDocuments(STAGING_CLEANUP_CUTOFF),
      );

      expect(
        (await helpers.findStoredDocuments()).map((storedDocument) => storedDocument.id),
      ).toEqual([keptDocumentId]);
    });
  });
});
