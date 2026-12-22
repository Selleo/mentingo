import {
  MAX_INGESTION_FILE_COUNT,
  MAX_INGESTION_FILE_SIZE_BYTES,
  SYSTEM_ROLE_SLUGS,
} from "@repo/shared";
import request from "supertest";
import { match } from "ts-pattern";

import { DOCUMENT_STATUS } from "src/ingestion/ingestion.constants";
import { DB, DB_ADMIN } from "src/storage/db/db.providers";

import { createE2ETest } from "../../../test/create-e2e-test";
import {
  DOCX_INGESTION_FIXTURE,
  PDF_INGESTION_FIXTURE,
  calculateUploadChecksum,
  createFakeEmbedding,
  createIngestionHelpers,
  createTextUploadFixture,
  readEmbeddedContents,
  resetEmbeddingProvider,
  spyOnEmbeddingProvider,
} from "../../../test/helpers/ingestion";
import { truncateAllTables } from "../../../test/helpers/test-helpers";
import { PDF_UPLOAD_FIXTURE, createPngUploadFixture } from "../../../test/helpers/upload-fixtures";

import {
  DOCUMENT_ACCESS_CASES,
  DOCUMENT_ACCESS_OUTCOMES,
  DOCUMENT_OPERATIONS,
  DOCUMENT_REQUESTERS,
  INGESTED_FILE_CASES,
  INGESTED_FILE_FORMATS,
  LONG_TEXT_PARAGRAPHS,
  PDF_TEXT_CONTENT,
  PLAIN_TEXT_CONTENT,
  UPLOAD_REJECTIONS,
  UPLOAD_REJECTION_CASES,
} from "./ingestion-documents.scenarios";

import type {
  DocumentAccessOutcome,
  DocumentOperation,
  DocumentRequester,
  IngestedFileFormat,
  UploadRejection,
} from "./ingestion-documents.scenarios";
import type { INestApplication } from "@nestjs/common";
import type { DatabasePg, UUIDType } from "src/common";
import type { SignedInUser } from "test/helpers/course-enrollment";
import type { EmbeddingProviderSpy } from "test/helpers/ingestion";
import type { UploadFixture } from "test/helpers/upload-fixtures";

jest.mock("src/file/validation/detectFileType", () =>
  jest.requireActual("../../../test/helpers/file-type-detection-double"),
);

const INGESTION_FAILED_RESPONSE = { message: "ingestion.error.jobFailed" };

/** Failed jobs are retried twice with exponential backoff before the upload answers. */
const FAILED_INGESTION_TIMEOUT_MS = 20_000;

const SAFETY_NOTES_FIXTURE = createTextUploadFixture("safety-notes.txt", PLAIN_TEXT_CONTENT);

describe("Document ingestion (e2e)", () => {
  let app: INestApplication;
  let db: DatabasePg;
  let dbAdmin: DatabasePg;
  let defaultTenantId: UUIDType;
  let runAsTenant: <T>(tenantId: UUIDType, fn: () => Promise<T>) => Promise<T>;
  let helpers: ReturnType<typeof createIngestionHelpers>;
  let embeddingProvider: EmbeddingProviderSpy;

  beforeAll(async () => {
    const e2e = await createE2ETest({ useDbProxy: true });

    app = e2e.app;
    db = app.get(DB);
    dbAdmin = app.get(DB_ADMIN);
    defaultTenantId = e2e.defaultTenantId;
    runAsTenant = e2e.runAsTenant;
    helpers = createIngestionHelpers({ app, db, dbAdmin, defaultTenantId, runAsTenant });
    embeddingProvider = spyOnEmbeddingProvider(app);
  });

  afterAll(async () => {
    embeddingProvider.mockRestore();
    await app.close();
  });

  const truncateIngestionState = () =>
    runAsTenant(defaultTenantId, () => truncateAllTables(dbAdmin, db));

  beforeEach(async () => {
    await truncateIngestionState();
    resetEmbeddingProvider(embeddingProvider);
  });

  afterEach(async () => {
    await truncateIngestionState();
  });

  const arrangeAuthorWithLesson = async () => {
    const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
    const lesson = await helpers.arrangeAiMentorLesson(author.user.id);

    return { author, ...lesson };
  };

  const uploadFixtureFor = (format: IngestedFileFormat): UploadFixture =>
    match(format)
      .with(INGESTED_FILE_FORMATS.PLAIN_TEXT, () => SAFETY_NOTES_FIXTURE)
      .with(INGESTED_FILE_FORMATS.PDF, () => PDF_INGESTION_FIXTURE)
      .with(INGESTED_FILE_FORMATS.WORD_DOCUMENT, () => DOCX_INGESTION_FIXTURE)
      .exhaustive();

  const readyDocument = ({
    upload,
    contentType,
    chunkContents,
    aiMentorLessonIds,
    tenantId = defaultTenantId,
  }: {
    upload: UploadFixture;
    contentType: string;
    chunkContents: readonly string[];
    aiMentorLessonIds: UUIDType[];
    tenantId?: UUIDType;
  }) => ({
    id: expect.any(String),
    tenantId,
    fileName: upload.filename,
    contentType,
    byteSize: upload.body.length,
    status: DOCUMENT_STATUS.READY,
    errorMessage: null,
    metadata: expect.any(Object),
    chunks: chunkContents.map((content, chunkIndex) => ({
      chunkIndex,
      content,
      embedding: createFakeEmbedding(content),
    })),
    aiMentorLessonIds,
  });

  const failedDocument = ({
    upload,
    errorMessage,
    metadata = null,
    aiMentorLessonIds,
  }: {
    upload: UploadFixture;
    errorMessage: string;
    metadata?: Record<string, string> | null;
    aiMentorLessonIds: UUIDType[];
  }) => ({
    id: expect.any(String),
    tenantId: defaultTenantId,
    fileName: upload.filename,
    contentType: upload.contentType,
    byteSize: upload.body.length,
    status: DOCUMENT_STATUS.FAILED,
    errorMessage,
    metadata,
    chunks: [],
    aiMentorLessonIds,
  });

  describe("uploading files", () => {
    it.each(INGESTED_FILE_CASES)(
      "embeds the text of an uploaded $format file and lists it for the lesson",
      async ({ format, expectedContentType, expectedChunkContent }) => {
        const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();
        const upload = uploadFixtureFor(format);

        const response = await helpers.ingestFiles(author, lessonId, [upload]).expect(201);

        expect(response.body).toEqual({ data: { message: "Ingested files successfully" } });
        const [storedDocument] = await helpers.findStoredDocuments();
        expect(await helpers.findStoredDocuments()).toEqual([
          readyDocument({
            upload,
            contentType: expectedContentType,
            chunkContents: [expectedChunkContent],
            aiMentorLessonIds: [aiMentorLessonId],
          }),
        ]);
        const listResponse = await helpers.listLessonDocuments(author, lessonId).expect(200);
        expect(listResponse.body).toEqual({
          data: [
            {
              id: await helpers.findDocumentLinkId(storedDocument.id, aiMentorLessonId),
              name: upload.filename,
              type: expectedContentType,
              size: upload.body.length,
            },
          ],
        });
      },
    );

    it("splits long text into ordered chunks, each stored with its own embedding", async () => {
      const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();
      const upload = createTextUploadFixture(
        "confined-spaces.txt",
        LONG_TEXT_PARAGRAPHS.join("\n\n"),
      );

      await helpers.ingestFiles(author, lessonId, [upload]).expect(201);

      expect(await helpers.findStoredDocuments()).toEqual([
        readyDocument({
          upload,
          contentType: upload.contentType,
          chunkContents: LONG_TEXT_PARAGRAPHS,
          aiMentorLessonIds: [aiMentorLessonId],
        }),
      ]);
      expect(readEmbeddedContents(embeddingProvider)).toEqual(LONG_TEXT_PARAGRAPHS);
    });

    it("ingests every file of a multi-file upload as its own document", async () => {
      const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();

      await helpers
        .ingestFiles(author, lessonId, [SAFETY_NOTES_FIXTURE, PDF_INGESTION_FIXTURE])
        .expect(201);

      const storedDocuments = await helpers.findStoredDocuments();
      expect(storedDocuments).toHaveLength(2);
      expect(storedDocuments).toEqual(
        expect.arrayContaining([
          readyDocument({
            upload: SAFETY_NOTES_FIXTURE,
            contentType: SAFETY_NOTES_FIXTURE.contentType,
            chunkContents: [PLAIN_TEXT_CONTENT],
            aiMentorLessonIds: [aiMentorLessonId],
          }),
          readyDocument({
            upload: PDF_INGESTION_FIXTURE,
            contentType: PDF_INGESTION_FIXTURE.contentType,
            chunkContents: [PDF_TEXT_CONTENT],
            aiMentorLessonIds: [aiMentorLessonId],
          }),
        ]),
      );
    });

    it("reuses an already ingested file for another lesson without embedding it again", async () => {
      const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();
      const secondLesson = await helpers.arrangeAiMentorLesson(author.user.id);

      await helpers.ingestFiles(author, lessonId, [SAFETY_NOTES_FIXTURE]).expect(201);
      await helpers.ingestFiles(author, secondLesson.lessonId, [SAFETY_NOTES_FIXTURE]).expect(201);

      expect(await helpers.findStoredDocuments()).toEqual([
        readyDocument({
          upload: SAFETY_NOTES_FIXTURE,
          contentType: SAFETY_NOTES_FIXTURE.contentType,
          chunkContents: [PLAIN_TEXT_CONTENT],
          aiMentorLessonIds: expect.arrayContaining([
            aiMentorLessonId,
            secondLesson.aiMentorLessonId,
          ]),
        }),
      ]);
      expect(readEmbeddedContents(embeddingProvider)).toEqual([PLAIN_TEXT_CONTENT]);
    });

    it("ingests a file that another tenant already ingested", async () => {
      const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();
      const otherTenantId = await helpers.arrangeOtherTenant();
      const otherTenantDocument = await helpers.arrangeDocument({
        tenantId: otherTenantId,
        document: {
          fileName: SAFETY_NOTES_FIXTURE.filename,
          checksum: calculateUploadChecksum(SAFETY_NOTES_FIXTURE),
          status: DOCUMENT_STATUS.READY,
        },
      });

      await helpers.ingestFiles(author, lessonId, [SAFETY_NOTES_FIXTURE]).expect(201);

      expect(await helpers.findStoredDocuments()).toEqual([
        expect.objectContaining({ id: otherTenantDocument.id, tenantId: otherTenantId }),
        readyDocument({
          upload: SAFETY_NOTES_FIXTURE,
          contentType: SAFETY_NOTES_FIXTURE.contentType,
          chunkContents: [PLAIN_TEXT_CONTENT],
          aiMentorLessonIds: [aiMentorLessonId],
        }),
      ]);
    });

    it.each(UPLOAD_REJECTION_CASES)(
      "rejects $rejection without ingesting anything",
      async ({ rejection, expectedStatus, expectedMessage }) => {
        const { author, lessonId } = await arrangeAuthorWithLesson();

        const response = await match<UploadRejection>(rejection)
          .with(UPLOAD_REJECTIONS.UNSUPPORTED_FILE_TYPE, async () =>
            helpers.ingestFiles(author, lessonId, [await createPngUploadFixture()]),
          )
          .with(UPLOAD_REJECTIONS.TOO_MANY_FILES, () =>
            helpers.ingestFiles(
              author,
              lessonId,
              Array.from({ length: MAX_INGESTION_FILE_COUNT + 1 }, (_file, fileNumber) =>
                createTextUploadFixture(`notes-${fileNumber}.txt`, `Safety note ${fileNumber}`),
              ),
            ),
          )
          .with(UPLOAD_REJECTIONS.FILE_TOO_LARGE, () =>
            helpers.ingestFiles(author, lessonId, [
              createTextUploadFixture(
                "oversized.txt",
                "a".repeat(MAX_INGESTION_FILE_SIZE_BYTES + 1),
              ),
            ]),
          )
          .with(UPLOAD_REJECTIONS.NO_FILES, () => helpers.ingestFiles(author, lessonId, []))
          .with(UPLOAD_REJECTIONS.UNKNOWN_LESSON, () =>
            helpers.ingestFiles(author, "00000000-0000-4000-8000-000000000000", [
              SAFETY_NOTES_FIXTURE,
            ]),
          )
          .exhaustive();

        expect(response.status).toBe(expectedStatus);
        expect(response.body).toMatchObject({ message: expectedMessage });
        expect(await helpers.findStoredDocuments()).toEqual([]);
        expect(embeddingProvider).not.toHaveBeenCalled();
      },
    );
  });

  describe("failed ingestion", () => {
    it(
      "marks the document failed when the file has no extractable text",
      async () => {
        const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();

        const response = await helpers.ingestFiles(author, lessonId, [PDF_UPLOAD_FIXTURE]);

        expect(response.body).toEqual(INGESTION_FAILED_RESPONSE);
        expect(await helpers.findStoredDocuments()).toEqual([
          failedDocument({
            upload: PDF_UPLOAD_FIXTURE,
            errorMessage: "ingestion.error.noExtractableText",
            aiMentorLessonIds: [aiMentorLessonId],
          }),
        ]);
        const listResponse = await helpers.listLessonDocuments(author, lessonId).expect(200);
        expect(listResponse.body).toEqual({ data: [] });
      },
      FAILED_INGESTION_TIMEOUT_MS,
    );

    it(
      "marks the document failed without chunks when the embedding provider fails",
      async () => {
        const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();
        embeddingProvider.mockRejectedValue(new Error("Embedding provider unavailable"));

        const response = await helpers.ingestFiles(author, lessonId, [SAFETY_NOTES_FIXTURE]);

        expect(response.body).toEqual(INGESTION_FAILED_RESPONSE);
        expect(await helpers.findStoredDocuments()).toEqual([
          failedDocument({
            upload: SAFETY_NOTES_FIXTURE,
            errorMessage: "Embedding provider unavailable",
            metadata: { source: "blob", blobType: SAFETY_NOTES_FIXTURE.contentType },
            aiMentorLessonIds: [aiMentorLessonId],
          }),
        ]);
        expect(await helpers.countStoredChunks()).toBe(0);
      },
      FAILED_INGESTION_TIMEOUT_MS,
    );

    it(
      "replaces a failed document when the same file is uploaded again",
      async () => {
        const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();
        embeddingProvider.mockRejectedValue(new Error("Embedding provider unavailable"));
        await helpers.ingestFiles(author, lessonId, [SAFETY_NOTES_FIXTURE]).expect(500);
        const [failedAttempt] = await helpers.findStoredDocuments();
        resetEmbeddingProvider(embeddingProvider);

        await helpers.ingestFiles(author, lessonId, [SAFETY_NOTES_FIXTURE]).expect(201);

        const storedDocuments = await helpers.findStoredDocuments();
        expect(storedDocuments).toEqual([
          readyDocument({
            upload: SAFETY_NOTES_FIXTURE,
            contentType: SAFETY_NOTES_FIXTURE.contentType,
            chunkContents: [PLAIN_TEXT_CONTENT],
            aiMentorLessonIds: [aiMentorLessonId],
          }),
        ]);
        expect(storedDocuments[0].id).not.toBe(failedAttempt.id);
      },
      FAILED_INGESTION_TIMEOUT_MS,
    );

    it(
      "stores nothing when the lesson has no AI mentor",
      async () => {
        const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);
        const contentLesson = await helpers.arrangeContentLesson(author.user.id);

        const response = await helpers.ingestFiles(author, contentLesson.id, [
          SAFETY_NOTES_FIXTURE,
        ]);

        expect(response.body).toEqual(INGESTION_FAILED_RESPONSE);
        expect(await helpers.findStoredDocuments()).toEqual([]);
        expect(embeddingProvider).not.toHaveBeenCalled();
      },
      FAILED_INGESTION_TIMEOUT_MS,
    );
  });

  describe("removing files from a lesson", () => {
    it("deletes the document and its chunks when its only lesson link is removed", async () => {
      const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();
      await helpers.ingestFiles(author, lessonId, [SAFETY_NOTES_FIXTURE]).expect(201);
      const [storedDocument] = await helpers.findStoredDocuments();
      const documentLinkId = await helpers.findDocumentLinkId(storedDocument.id, aiMentorLessonId);

      const response = await helpers.deleteDocumentLink(author, documentLinkId).expect(200);

      expect(response.body).toEqual({ data: { message: "Successfully deleted document link" } });
      expect(await helpers.findStoredDocuments()).toEqual([]);
      expect(await helpers.countStoredChunks()).toBe(0);
    });

    it("keeps a shared document for the lessons that still use it", async () => {
      const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();
      const secondLesson = await helpers.arrangeAiMentorLesson(author.user.id);
      const sharedDocument = await helpers.arrangeDocument({
        linkedAiMentorLessonIds: [aiMentorLessonId, secondLesson.aiMentorLessonId],
      });

      await helpers
        .deleteDocumentLink(
          author,
          await helpers.findDocumentLinkId(sharedDocument.id, aiMentorLessonId),
        )
        .expect(200);

      expect(await helpers.findStoredDocuments()).toEqual([
        expect.objectContaining({
          id: sharedDocument.id,
          aiMentorLessonIds: [secondLesson.aiMentorLessonId],
        }),
      ]);
      const firstLessonFiles = await helpers.listLessonDocuments(author, lessonId).expect(200);
      const secondLessonFiles = await helpers
        .listLessonDocuments(author, secondLesson.lessonId)
        .expect(200);
      expect({ first: firstLessonFiles.body.data, second: secondLessonFiles.body.data }).toEqual({
        first: [],
        second: [expect.objectContaining({ name: sharedDocument.fileName })],
      });
    });

    it("deletes the only document of a removed lesson", async () => {
      const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();
      await helpers.arrangeDocument({ linkedAiMentorLessonIds: [aiMentorLessonId] });

      await request(app.getHttpServer())
        .delete("/api/lesson")
        .query({ lessonId })
        .set("Cookie", author.cookies)
        .expect(200);

      expect(await helpers.findStoredDocuments()).toEqual([]);
    });

    it("deletes only the documents that a removed lesson alone used", async () => {
      const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();
      const keptLesson = await helpers.arrangeAiMentorLesson(author.user.id);
      await helpers.arrangeDocument({ linkedAiMentorLessonIds: [aiMentorLessonId] });
      const sharedDocument = await helpers.arrangeDocument({
        linkedAiMentorLessonIds: [aiMentorLessonId, keptLesson.aiMentorLessonId],
      });
      const keptLessonDocument = await helpers.arrangeDocument({
        linkedAiMentorLessonIds: [keptLesson.aiMentorLessonId],
      });

      await request(app.getHttpServer())
        .delete("/api/lesson")
        .query({ lessonId })
        .set("Cookie", author.cookies)
        .expect(200);

      const remainingDocuments = await helpers.findStoredDocuments();
      expect(
        remainingDocuments.map(({ id, aiMentorLessonIds }) => ({ id, aiMentorLessonIds })),
      ).toEqual(
        expect.arrayContaining([
          { id: sharedDocument.id, aiMentorLessonIds: [keptLesson.aiMentorLessonId] },
          { id: keptLessonDocument.id, aiMentorLessonIds: [keptLesson.aiMentorLessonId] },
        ]),
      );
      expect(remainingDocuments).toHaveLength(2);
    });

    it("answers not found for an unknown document link", async () => {
      const author = await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

      await helpers.deleteDocumentLink(author, "00000000-0000-4000-8000-000000000000").expect(404);
    });
  });

  describe.each(Object.values(DOCUMENT_OPERATIONS))("access to %s a lesson", (operation) => {
    const arrangeLessonRequestedBy = (requester: DocumentRequester) =>
      match(requester)
        .with(DOCUMENT_REQUESTERS.COURSE_AUTHOR, async () => {
          const { author, lessonId, aiMentorLessonId } = await arrangeAuthorWithLesson();

          return { actor: author, lessonId, aiMentorLessonId, tenantId: defaultTenantId };
        })
        .with(DOCUMENT_REQUESTERS.ADMIN, async () => {
          const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

          return {
            actor: await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN),
            ...(await helpers.arrangeAiMentorLesson(author.id)),
            tenantId: defaultTenantId,
          };
        })
        .with(DOCUMENT_REQUESTERS.OTHER_AUTHOR, async () => {
          const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

          return {
            actor: await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR),
            ...(await helpers.arrangeAiMentorLesson(author.id)),
            tenantId: defaultTenantId,
          };
        })
        .with(DOCUMENT_REQUESTERS.STUDENT, async () => {
          const author = await helpers.arrangeUser(SYSTEM_ROLE_SLUGS.CONTENT_CREATOR);

          return {
            actor: await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.STUDENT),
            ...(await helpers.arrangeAiMentorLesson(author.id)),
            tenantId: defaultTenantId,
          };
        })
        .with(DOCUMENT_REQUESTERS.OUTSIDE_TENANT_ADMIN, async () => {
          const tenantId = await helpers.arrangeOtherTenant();

          return {
            actor: await helpers.arrangeSignedInUser(SYSTEM_ROLE_SLUGS.ADMIN),
            ...(await helpers.arrangeAiMentorLessonInTenant(tenantId)),
            tenantId,
          };
        })
        .exhaustive();

    const requestOperation = (
      actor: SignedInUser,
      lessonId: UUIDType,
      documentLinkId: UUIDType,
    ): request.Test =>
      match<DocumentOperation, request.Test>(operation)
        .with(DOCUMENT_OPERATIONS.INGEST, () =>
          helpers.ingestFiles(actor, lessonId, [SAFETY_NOTES_FIXTURE]),
        )
        .with(DOCUMENT_OPERATIONS.LIST, () => helpers.listLessonDocuments(actor, lessonId))
        .with(DOCUMENT_OPERATIONS.DELETE_LINK, () =>
          helpers.deleteDocumentLink(actor, documentLinkId),
        )
        .exhaustive();

    const expectedStatusFor = (outcome: DocumentAccessOutcome) =>
      match(outcome)
        .with(DOCUMENT_ACCESS_OUTCOMES.ALLOWED, () =>
          match<DocumentOperation>(operation)
            .with(DOCUMENT_OPERATIONS.INGEST, () => 201)
            .with(DOCUMENT_OPERATIONS.LIST, DOCUMENT_OPERATIONS.DELETE_LINK, () => 200)
            .exhaustive(),
        )
        .with(DOCUMENT_ACCESS_OUTCOMES.FORBIDDEN, () => 403)
        .with(DOCUMENT_ACCESS_OUTCOMES.NOT_FOUND, () => 404)
        .exhaustive();

    it.each(DOCUMENT_ACCESS_CASES)("$outcome for $requester", async ({ requester, outcome }) => {
      const { actor, lessonId, aiMentorLessonId, tenantId } =
        await arrangeLessonRequestedBy(requester);
      const linkedDocument = await helpers.arrangeDocument({
        tenantId,
        linkedAiMentorLessonIds: [aiMentorLessonId],
      });
      const documentLinkId = await helpers.findDocumentLinkId(linkedDocument.id, aiMentorLessonId);
      const documentsBeforeRequest = await helpers.findStoredDocuments();

      const response = await requestOperation(actor, lessonId, documentLinkId);

      expect(response.status).toBe(expectedStatusFor(outcome));
      if (outcome !== DOCUMENT_ACCESS_OUTCOMES.ALLOWED) {
        expect(await helpers.findStoredDocuments()).toEqual(documentsBeforeRequest);
      }
    });
  });
});
