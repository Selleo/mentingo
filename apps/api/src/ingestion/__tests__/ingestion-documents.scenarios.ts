import { ALLOWED_FILE_TYPES_MAP } from "src/ingestion/ingestion.config";

export const INGESTED_FILE_FORMATS = {
  PLAIN_TEXT: "plain text",
  PDF: "PDF",
  WORD_DOCUMENT: "Word document",
} as const;

export type IngestedFileFormat = (typeof INGESTED_FILE_FORMATS)[keyof typeof INGESTED_FILE_FORMATS];

export const PLAIN_TEXT_CONTENT =
  "Scaffolders tie off their harness before climbing above two metres.";

export const PDF_TEXT_CONTENT = "Crane operators inspect the hook block before every lift.";

export const INGESTED_FILE_CASES = [
  {
    format: INGESTED_FILE_FORMATS.PLAIN_TEXT,
    expectedContentType: ALLOWED_FILE_TYPES_MAP.TXT,
    expectedChunkContent: PLAIN_TEXT_CONTENT,
  },
  {
    format: INGESTED_FILE_FORMATS.PDF,
    expectedContentType: ALLOWED_FILE_TYPES_MAP.PDF,
    expectedChunkContent: PDF_TEXT_CONTENT,
  },
  {
    format: INGESTED_FILE_FORMATS.WORD_DOCUMENT,
    expectedContentType: ALLOWED_FILE_TYPES_MAP.DOCX,
    expectedChunkContent: "Forklift drivers check the mast chains at the start of each shift.",
  },
] as const;

/** Each paragraph fits one 256-character chunk; together they exceed it, so they split apart. */
export const LONG_TEXT_PARAGRAPHS = [
  "Before entering a confined space, test the atmosphere for oxygen, flammable gases and toxic vapours, and keep testing at regular intervals for as long as anyone remains inside the space.",
  "An attendant stays outside the entrance for the whole entry, keeps count of everyone inside, maintains contact with them and summons the rescue team without entering the space themselves.",
  "Ventilate the space continuously, lock out every energy source that feeds it, and never use pure oxygen to sweeten the air, because it turns ordinary materials into serious fire hazards.",
] as const;

export const UPLOAD_REJECTIONS = {
  UNSUPPORTED_FILE_TYPE: "an image instead of a document",
  TOO_MANY_FILES: "more files than one upload accepts",
  FILE_TOO_LARGE: "a file above the ingestion size limit",
  NO_FILES: "a request without files",
  UNKNOWN_LESSON: "a lesson that does not exist",
} as const;

export type UploadRejection = (typeof UPLOAD_REJECTIONS)[keyof typeof UPLOAD_REJECTIONS];

export const UPLOAD_REJECTION_CASES = [
  {
    rejection: UPLOAD_REJECTIONS.UNSUPPORTED_FILE_TYPE,
    expectedStatus: 400,
    expectedMessage: "files.toast.invalidFileType",
  },
  {
    rejection: UPLOAD_REJECTIONS.TOO_MANY_FILES,
    expectedStatus: 400,
    expectedMessage: "Exceeded max number of files",
  },
  {
    rejection: UPLOAD_REJECTIONS.FILE_TOO_LARGE,
    expectedStatus: 400,
    expectedMessage: "files.toast.fileTooLarge",
  },
  {
    rejection: UPLOAD_REJECTIONS.NO_FILES,
    expectedStatus: 400,
    expectedMessage: "File is required",
  },
  {
    rejection: UPLOAD_REJECTIONS.UNKNOWN_LESSON,
    expectedStatus: 404,
    expectedMessage: "Lesson not found",
  },
] as const;

export const DOCUMENT_OPERATIONS = {
  INGEST: "upload files to",
  LIST: "list the files of",
  DELETE_LINK: "remove a file from",
} as const;

export type DocumentOperation = (typeof DOCUMENT_OPERATIONS)[keyof typeof DOCUMENT_OPERATIONS];

export const DOCUMENT_REQUESTERS = {
  COURSE_AUTHOR: "the course author",
  ADMIN: "an admin",
  OTHER_AUTHOR: "an author of other courses",
  STUDENT: "a student",
  OUTSIDE_TENANT_ADMIN: "an admin outside the lesson's tenant",
} as const;

export type DocumentRequester = (typeof DOCUMENT_REQUESTERS)[keyof typeof DOCUMENT_REQUESTERS];

export const DOCUMENT_ACCESS_OUTCOMES = {
  ALLOWED: "is allowed",
  FORBIDDEN: "is forbidden",
  NOT_FOUND: "cannot find the lesson",
} as const;

export type DocumentAccessOutcome =
  (typeof DOCUMENT_ACCESS_OUTCOMES)[keyof typeof DOCUMENT_ACCESS_OUTCOMES];

export const DOCUMENT_ACCESS_CASES = [
  { requester: DOCUMENT_REQUESTERS.COURSE_AUTHOR, outcome: DOCUMENT_ACCESS_OUTCOMES.ALLOWED },
  { requester: DOCUMENT_REQUESTERS.ADMIN, outcome: DOCUMENT_ACCESS_OUTCOMES.ALLOWED },
  { requester: DOCUMENT_REQUESTERS.OTHER_AUTHOR, outcome: DOCUMENT_ACCESS_OUTCOMES.FORBIDDEN },
  { requester: DOCUMENT_REQUESTERS.STUDENT, outcome: DOCUMENT_ACCESS_OUTCOMES.FORBIDDEN },
  {
    requester: DOCUMENT_REQUESTERS.OUTSIDE_TENANT_ADMIN,
    outcome: DOCUMENT_ACCESS_OUTCOMES.NOT_FOUND,
  },
] as const;
