import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";

import { LESSON_TYPES } from "@repo/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import request from "supertest";

import { AI_MENTOR_RAG_EMBEDDING_DIMENSIONS } from "src/ai/ai-runtime.constants";
import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { ALLOWED_FILE_TYPES_MAP } from "src/ingestion/ingestion.config";
import { docChunks, documents, documentToAiMentorLesson } from "src/storage/schema";

import { createAiMentorLessonFactory } from "../factory/ai-mentor-lesson.factory";
import { createChapterFactory } from "../factory/chapter.factory";
import { createCourseFactory } from "../factory/course.factory";
import { createDocumentFactory } from "../factory/document.factory";
import { createLessonFactory } from "../factory/lesson.factory";
import { createTenantFactory } from "../factory/tenant.factory";
import { createUserFactory } from "../factory/user.factory";

import { createCourseEnrollmentHelpers } from "./course-enrollment";

import type { SignedInUser } from "./course-enrollment";
import type { UploadFixture } from "./upload-fixtures";
import type { INestApplication } from "@nestjs/common";
import type { LessonTypes } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type { DocumentTest } from "test/factory/document.factory";

const INGESTION_FIXTURES_DIRECTORY = join(__dirname, "../../src/ingestion/services/fixtures");

/** Steps of 1/64 are exact in pgvector's float4 storage, so stored vectors compare equal. */
const EMBEDDING_VALUE_STEPS = 64;

export const PDF_INGESTION_FIXTURE: UploadFixture = {
  filename: "crane-safety.pdf",
  contentType: ALLOWED_FILE_TYPES_MAP.PDF,
  body: readFileSync(join(INGESTION_FIXTURES_DIRECTORY, "ingestion-crane-safety.pdf")),
};

export const DOCX_INGESTION_FIXTURE: UploadFixture = {
  filename: "forklift-safety.docx",
  contentType: ALLOWED_FILE_TYPES_MAP.DOCX,
  body: readFileSync(join(INGESTION_FIXTURES_DIRECTORY, "ingestion-forklift-safety.docx")),
};

export const createTextUploadFixture = (filename: string, text: string): UploadFixture => ({
  filename,
  contentType: ALLOWED_FILE_TYPES_MAP.TXT,
  body: Buffer.from(text, "utf-8"),
});

/** Builds the in-memory upload that services receive from Multer, for flows without an HTTP entry. */
export const createMulterFile = (upload: UploadFixture): Express.Multer.File => ({
  fieldname: "files",
  originalname: upload.filename,
  encoding: "7bit",
  mimetype: upload.contentType,
  size: upload.body.length,
  buffer: upload.body,
  stream: Readable.from(upload.body),
  destination: "",
  filename: "",
  path: "",
});

/** Matches the checksum ingestion keys documents by: the file name followed by its content. */
export const calculateUploadChecksum = (upload: UploadFixture) =>
  createHash("sha256").update(upload.filename).update(upload.body).digest("hex");

/** Derives a stable vector from the text, so each chunk's stored embedding identifies its content. */
export const createFakeEmbedding = (content: string) =>
  Array.from(
    { length: AI_MENTOR_RAG_EMBEDDING_DIMENSIONS },
    (_value, position) =>
      (content.charCodeAt(position % content.length) % EMBEDDING_VALUE_STEPS) /
      EMBEDDING_VALUE_STEPS,
  );

export type EmbeddingProviderSpy = jest.SpiedFunction<AiRuntimeService["createEmbeddings"]>;

/** Replaces the embedding provider call, the only external dependency of the ingestion pipeline. */
export const spyOnEmbeddingProvider = (app: INestApplication): EmbeddingProviderSpy =>
  jest.spyOn(app.get(AiRuntimeService), "createEmbeddings");

export const resetEmbeddingProvider = (embeddingProvider: EmbeddingProviderSpy) => {
  embeddingProvider.mockReset();
  embeddingProvider.mockImplementation(async (contents) => contents.map(createFakeEmbedding));
};

/** Texts the embedding provider was asked to embed, across every call. */
export const readEmbeddedContents = (embeddingProvider: EmbeddingProviderSpy) =>
  embeddingProvider.mock.calls.flatMap(([contents]) => contents);

type RunAsTenant = <T>(tenantId: UUIDType, fn: () => Promise<T>) => Promise<T>;

export const createIngestionHelpers = ({
  app,
  db,
  dbAdmin,
  defaultTenantId,
  runAsTenant,
}: {
  app: INestApplication;
  db: DatabasePg;
  dbAdmin: DatabasePg;
  defaultTenantId: UUIDType;
  runAsTenant: RunAsTenant;
}) => {
  const runInTenant = <T>(fn: () => Promise<T>) => runAsTenant(defaultTenantId, fn);
  const enrollmentHelpers = createCourseEnrollmentHelpers({ app, db, runInTenant });

  const seedLesson = async (authorId: UUIDType, type: LessonTypes) => {
    const course = await createCourseFactory(db).create({ authorId });
    const chapter = await createChapterFactory(db).create({
      courseId: course.id,
      authorId,
      lessonCount: 1,
    });

    return createLessonFactory(db).create({ chapterId: chapter.id, type });
  };

  const seedAiMentorLesson = async (authorId: UUIDType) => {
    const lesson = await seedLesson(authorId, LESSON_TYPES.AI_MENTOR);
    const aiMentorLesson = await createAiMentorLessonFactory(db).create({ lessonId: lesson.id });

    return { lessonId: lesson.id, aiMentorLessonId: aiMentorLesson.id };
  };

  const arrangeAiMentorLesson = (authorId: UUIDType) =>
    runInTenant(() => seedAiMentorLesson(authorId));

  const arrangeContentLesson = (authorId: UUIDType) =>
    runInTenant(() => seedLesson(authorId, LESSON_TYPES.CONTENT));

  const arrangeOtherTenant = async () => (await createTenantFactory(dbAdmin).create()).id;

  /** Seeds an AI mentor lesson, with its own author, inside a separate tenant. */
  const arrangeAiMentorLessonInTenant = (tenantId: UUIDType) =>
    runAsTenant(tenantId, async () => {
      const author = await createUserFactory(db).create({ tenantId });

      return seedAiMentorLesson(author.id);
    });

  const arrangeDocument = ({
    tenantId = defaultTenantId,
    linkedAiMentorLessonIds = [],
    document = {},
  }: {
    tenantId?: UUIDType;
    linkedAiMentorLessonIds?: UUIDType[];
    document?: Partial<DocumentTest>;
  }) =>
    runAsTenant(tenantId, () =>
      createDocumentFactory(db)
        .linkedTo(...linkedAiMentorLessonIds)
        .create(document),
    );

  const findDocumentLinkId = async (documentId: UUIDType, aiMentorLessonId: UUIDType) => {
    const [link] = await dbAdmin
      .select({ id: documentToAiMentorLesson.id })
      .from(documentToAiMentorLesson)
      .where(
        and(
          eq(documentToAiMentorLesson.documentId, documentId),
          eq(documentToAiMentorLesson.aiMentorLessonId, aiMentorLessonId),
        ),
      );

    if (!link) {
      throw new Error(
        `Document ${documentId} is not linked to AI mentor lesson ${aiMentorLessonId}`,
      );
    }

    return link.id;
  };

  /**
   * Reads stored documents with their chunks and lesson links across tenants. Every test starts
   * from truncated tables, so these are the documents the test produced.
   */
  const findStoredDocuments = async () => {
    const storedDocuments = await dbAdmin
      .select({
        id: documents.id,
        tenantId: documents.tenantId,
        fileName: documents.fileName,
        contentType: documents.contentType,
        byteSize: documents.byteSize,
        status: documents.status,
        errorMessage: documents.errorMessage,
        metadata: documents.metadata,
      })
      .from(documents)
      .orderBy(asc(documents.createdAt));

    const documentIds = storedDocuments.map((document) => document.id);
    const storedChunks = documentIds.length
      ? await dbAdmin
          .select({
            documentId: docChunks.documentId,
            chunkIndex: docChunks.chunkIndex,
            content: docChunks.content,
            embedding: docChunks.embedding,
          })
          .from(docChunks)
          .where(inArray(docChunks.documentId, documentIds))
          .orderBy(asc(docChunks.chunkIndex))
      : [];
    const storedLinks = documentIds.length
      ? await dbAdmin
          .select({
            documentId: documentToAiMentorLesson.documentId,
            aiMentorLessonId: documentToAiMentorLesson.aiMentorLessonId,
          })
          .from(documentToAiMentorLesson)
          .where(inArray(documentToAiMentorLesson.documentId, documentIds))
      : [];

    return storedDocuments.map((document) => ({
      ...document,
      chunks: storedChunks
        .filter((chunk) => chunk.documentId === document.id)
        .map(({ chunkIndex, content, embedding }) => ({ chunkIndex, content, embedding })),
      aiMentorLessonIds: storedLinks
        .filter((link) => link.documentId === document.id)
        .map((link) => link.aiMentorLessonId),
    }));
  };

  const countStoredChunks = async () =>
    (await dbAdmin.select({ id: docChunks.id }).from(docChunks)).length;

  const ingestFiles = (actor: SignedInUser, lessonId: UUIDType, uploads: UploadFixture[]) =>
    uploads.reduce(
      (ingestRequest, upload) =>
        ingestRequest.attach("files", upload.body, {
          filename: upload.filename,
          contentType: upload.contentType,
        }),
      request(app.getHttpServer())
        .post("/api/ingestion/ingest")
        .set("Cookie", actor.cookies)
        .field("lessonId", lessonId),
    );

  const listLessonDocuments = (actor: SignedInUser, lessonId: UUIDType) =>
    request(app.getHttpServer()).get(`/api/ingestion/${lessonId}`).set("Cookie", actor.cookies);

  const deleteDocumentLink = (actor: SignedInUser, documentLinkId: UUIDType) =>
    request(app.getHttpServer())
      .delete(`/api/ingestion/${documentLinkId}`)
      .set("Cookie", actor.cookies);

  return {
    ...enrollmentHelpers,
    arrangeAiMentorLesson,
    arrangeContentLesson,
    arrangeOtherTenant,
    arrangeAiMentorLessonInTenant,
    arrangeDocument,
    findDocumentLinkId,
    findStoredDocuments,
    countStoredChunks,
    ingestFiles,
    listLessonDocuments,
    deleteDocumentLink,
  };
};
