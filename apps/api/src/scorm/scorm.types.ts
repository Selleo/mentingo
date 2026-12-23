import type { ScormRepository } from "./repositories/scorm.repository";
import type { InitScormImportBody } from "./schemas/scormImport.schema";
import type { ScormTusUploadState } from "./scorm-tus-upload.types";
import type {
  ScormCompletionStatus,
  SCORM_IMPORT_ACTION,
  ScormSuccessStatus,
  SupportedLanguages,
} from "@repo/shared";
import type AdmZip from "adm-zip";
import type { UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { CreateScormCourseBody } from "src/scorm/schemas/createScormCourse.schema";
import type { CreateScormLessonBody } from "src/scorm/schemas/createScormLesson.schema";
import type {
  ScormRuntimeCommitBody,
  ScormRuntimeFinishBody,
} from "src/scorm/schemas/scormRuntime.schema";

export type CreateScormCourseImportParams = {
  scormPackage: Express.Multer.File;
  metadata: CreateScormCourseBody;
  currentUser: CurrentUserType;
  isPlaywrightTest: boolean;
};

export type CreateScormLessonImportParams = {
  scormPackage: Express.Multer.File;
  metadata: CreateScormLessonBody;
  currentUser: CurrentUserType;
};

export type AttachScormLessonPackageParams = {
  lessonId: UUIDType;
  scormPackage: Express.Multer.File;
  metadata: Omit<CreateScormLessonBody, "chapterId">;
  currentUser: CurrentUserType;
};

export type InitTusImportParams = {
  importRequest: InitScormImportBody;
  currentUser: CurrentUserType;
};

export type InitTusImportResult = {
  packageId: UUIDType;
  uploadId: UUIDType;
  stagedFileReference: string;
  multipartUploadId: string;
};

export type CompleteTusImportParams = {
  session: ScormTusUploadState;
  currentUser: CurrentUserType;
};

export type ScormImportResult = {
  id: UUIDType;
  packageId: UUIDType;
  fileName: string;
  fileSize: number;
  mimeType: string;
  scoCount: number;
};

export type CompleteTusImportResult = ScormImportResult;

export type QueuedScormPackageFile = {
  stagedFileReference: string;
  originalname: string;
  mimetype: string;
  size: number;
};

type ScormImportJobDataBase = {
  packageId: UUIDType;
  scormPackage: QueuedScormPackageFile;
  currentUser: CurrentUserType;
  result?: ScormImportResult;
};

export type CreateScormCourseImportJobData = ScormImportJobDataBase & {
  action: typeof SCORM_IMPORT_ACTION.CREATE_COURSE;
  metadata: CreateScormCourseBody;
  isPlaywrightTest: boolean;
};

export type CreateScormLessonImportJobData = ScormImportJobDataBase & {
  action: typeof SCORM_IMPORT_ACTION.CREATE_LESSON;
  metadata: CreateScormLessonBody;
};

export type AttachScormLessonPackageJobData = ScormImportJobDataBase & {
  action: typeof SCORM_IMPORT_ACTION.ATTACH_LESSON_PACKAGE;
  lessonId: UUIDType;
  metadata: Omit<CreateScormLessonBody, "chapterId">;
};

export type ScormImportJobData =
  | CreateScormCourseImportJobData
  | CreateScormLessonImportJobData
  | AttachScormLessonPackageJobData;

export type StreamedScormImportJobData = {
  packageId: UUIDType;
  scormPackage: QueuedScormPackageFile;
  currentUser: CurrentUserType;
  importRequest: InitScormImportBody;
  result?: ScormImportResult;
};

export type AnyScormImportJobData = ScormImportJobData | StreamedScormImportJobData;

export type ScormImportJobSuccess = {
  success: true;
  data: ScormImportResult;
};

export type ScormImportJobFailure = {
  success: false;
  statusCode: number;
  message: string;
  response?: unknown;
};

export type ScormImportJobResult = ScormImportJobSuccess | ScormImportJobFailure;

export type ScormResourceManifest = {
  identifier: string;
  type?: string;
  scormType?: string;
  href?: string;
  xmlBase?: string;
  files: string[];
  dependencies: string[];
};

export type ScormItemManifest = {
  identifier: string;
  identifierRef?: string;
  title: string;
  parameters?: string;
  isVisible: boolean;
  parentIdentifier?: string;
  children: ScormItemManifest[];
};

export type ScormScoManifest = {
  item: ScormItemManifest;
  resource: ScormResourceManifest;
  href: string;
  launchPath: string;
  files: string[];
  displayOrder: number;
};

export type ParsedScormManifest = {
  manifestPath: string;
  manifestIdentifier?: string;
  version?: string;
  defaultOrganizationIdentifier?: string;
  organizationIdentifier?: string;
  title: string;
  resources: ScormResourceManifest[];
  items: ScormItemManifest[];
  scos: ScormScoManifest[];
};

export type PreparedPackageArtifacts = ScormPackageArtifacts & {
  entries: AdmZip.IZipEntry[];
  originalFile: BufferedScormPackage;
};

type PersistPackageParamsBase = {
  packageId: UUIDType;
  manifest: ParsedScormManifest;
  originalFileReference: string;
  extractedFilesReference: string;
  manifestEntryPoint: string;
  manifestReference: string;
  currentUser: CurrentUserType;
};

export type PersistCoursePackageParams = PersistPackageParamsBase & {
  courseId: UUIDType;
  courseVersionId: UUIDType;
  metadata: CreateScormCourseBody;
};

export type PersistLessonPackageParams = PersistPackageParamsBase & {
  lessonId: UUIDType;
  language: SupportedLanguages;
};

export type ScormRuntimeLaunchParams = {
  lessonId: UUIDType;
  scoId?: UUIDType;
  language: SupportedLanguages;
  currentUser: CurrentUserType;
};

export type ScormRuntimeCommitParams = {
  body: ScormRuntimeCommitBody;
  currentUser: CurrentUserType;
  finish: false;
};

export type ScormRuntimeFinishParams = {
  body: ScormRuntimeFinishBody;
  currentUser: CurrentUserType;
  finish: true;
};

export type UpsertScormRuntimeState = {
  attemptId: string;
  rawCmiJson: Record<string, string>;
  completionStatus: ScormCompletionStatus;
  successStatus: ScormSuccessStatus;
  scoreRaw?: string | null;
  scoreMin?: string | null;
  scoreMax?: string | null;
  lessonLocation?: string | null;
  suspendData?: string | null;
  sessionTime?: string | null;
  totalTime?: string | null;
  entry?: string | null;
  exit?: string | null;
};

export type ScormRuntimeValues = Record<string, string>;

export type StoredScormRuntimeState = {
  rawCmiJson: unknown;
  completionStatus: ScormCompletionStatus;
  successStatus: ScormSuccessStatus;
  totalTime: string | null;
};

export type ScormCourseImportTarget = Pick<
  CreateScormCourseImportJobData,
  "action" | "metadata" | "isPlaywrightTest"
>;

export type ScormLessonImportTarget = Pick<CreateScormLessonImportJobData, "action" | "metadata">;

export type ScormLessonPackageAttachTarget = Pick<
  AttachScormLessonPackageJobData,
  "action" | "lessonId" | "metadata"
>;

export type ScormImportTarget =
  | ScormCourseImportTarget
  | ScormLessonImportTarget
  | ScormLessonPackageAttachTarget;

export type ScormPackageRecord = Omit<PersistLessonPackageParams, "lessonId" | "language">;

export type PersistedScormImport = {
  id: UUIDType;
  packageId: UUIDType;
  publishCreatedEvent: () => Promise<unknown>;
};

export type ScormPackageArtifacts = {
  packageId: UUIDType;
  manifest: ParsedScormManifest;
  originalFileReference: string;
  extractedFilesReference: string;
  manifestReference: string;
};

export type StreamedScormPackageScan = {
  filePaths: Set<string>;
  manifestXml: string;
  manifestEntryName: string;
};

export type ScormImportStatusSubject = {
  action: ScormImportTarget["action"];
  userId: UUIDType;
  packageId: UUIDType;
  language: SupportedLanguages;
  result?: ScormImportResult;
};

export type ScormRuntimeRequestBody = (ScormRuntimeCommitParams | ScormRuntimeFinishParams)["body"];

export type LaunchableScormSco = NonNullable<
  Awaited<ReturnType<ScormRepository["findLaunchableSco"]>>
>;

export type ScormAttemptContext = NonNullable<
  Awaited<ReturnType<ScormRepository["findAttemptContextForUpdate"]>>
>;

export type BufferedScormPackage = Pick<
  Express.Multer.File,
  "buffer" | "originalname" | "mimetype" | "size"
>;
