import { faker } from "@faker-js/faker";
import { Factory } from "fishery";

import { ALLOWED_FILE_TYPES_MAP } from "src/ingestion/ingestion.config";
import { DOCUMENT_STATUS } from "src/ingestion/ingestion.constants";
import { documents, documentToAiMentorLesson } from "src/storage/schema";

import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { DatabasePg, UUIDType } from "src/common";

export type DocumentTest = Omit<InferInsertModel<typeof documents>, "tenantId">;

type DocumentTransientParams = { linkedAiMentorLessonIds: UUIDType[] };

class DocumentFactory extends Factory<
  DocumentTest,
  DocumentTransientParams,
  InferSelectModel<typeof documents>
> {
  /** Also assigns the document to AI mentor lessons, the way ingestion links uploaded files. */
  linkedTo(...aiMentorLessonIds: UUIDType[]) {
    return this.transient({ linkedAiMentorLessonIds: aiMentorLessonIds });
  }
}

export const createDocumentFactory = (db: DatabasePg) =>
  DocumentFactory.define(({ onCreate, transientParams }) => {
    onCreate(async (document) => {
      const [inserted] = await db.insert(documents).values(document).returning();

      for (const aiMentorLessonId of transientParams.linkedAiMentorLessonIds ?? []) {
        await db
          .insert(documentToAiMentorLesson)
          .values({ documentId: inserted.id, aiMentorLessonId });
      }

      return inserted;
    });

    return {
      id: faker.string.uuid(),
      fileName: faker.system.commonFileName("txt"),
      contentType: ALLOWED_FILE_TYPES_MAP.TXT,
      byteSize: faker.number.int({ min: 1, max: 10_000 }),
      checksum: faker.string.hexadecimal({ length: 64, casing: "lower", prefix: "" }),
      status: DOCUMENT_STATUS.READY,
      errorMessage: null,
      metadata: null,
    };
  });
