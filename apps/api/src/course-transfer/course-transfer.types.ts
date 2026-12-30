import type {
  COURSE_TRANSFER_CLAIM_OUTCOMES,
  COURSE_TRANSFER_DEPENDENCY_STATES,
  COURSE_TRANSFER_ENTITY_MAP_SCOPES,
  COURSE_TRANSFER_ERROR_CODES,
  COURSE_TRANSFER_JOB_STATES,
  COURSE_TRANSFER_KINDS,
  COURSE_TRANSFER_MODES,
  COURSE_TRANSFER_STATUSES,
  TARGET_VERSION_SYNC_MODES,
} from "./course-transfer.constants";
import type { MasterCourseExportSyncStatus } from "@repo/shared";
import type { DatabasePg, UUIDType } from "src/common";
import type {
  CourseTransferPreparedCourse,
  SourceSnapshot,
} from "src/course-transfer/types/course-transfer-graph.types";
import type { courseTransferOperations, courseTransferStreams } from "src/storage/schema";

export type CourseTransferKind = (typeof COURSE_TRANSFER_KINDS)[keyof typeof COURSE_TRANSFER_KINDS];

export type CourseTransferStatus =
  (typeof COURSE_TRANSFER_STATUSES)[keyof typeof COURSE_TRANSFER_STATUSES];

export type CourseTransferErrorCode =
  (typeof COURSE_TRANSFER_ERROR_CODES)[keyof typeof COURSE_TRANSFER_ERROR_CODES];

export type CourseTransferMode = (typeof COURSE_TRANSFER_MODES)[keyof typeof COURSE_TRANSFER_MODES];

export type CourseTransferJobState =
  (typeof COURSE_TRANSFER_JOB_STATES)[keyof typeof COURSE_TRANSFER_JOB_STATES];

export interface CourseTransferStreamKey {
  kind: CourseTransferKind;
  exportId: string;
  sourceTenantId: string;
  targetTenantId: string;
}

export interface CourseTransferRequest extends CourseTransferStreamKey {
  payload: Record<string, unknown>;
}

export interface CourseTransferLease extends CourseTransferStreamKey {
  streamId: string;
  operationId: string;
  revision: number;
  token: string;
}

export interface CourseTransferLeasedTransfer {
  commitDestinationWrite(
    transaction: DatabasePg,
    writeDestination: () => Promise<string>,
  ): Promise<string>;
  /** Parks the operation until every dependency is applied, releasing the lease meanwhile. */
  waitForDependencies(dependencies: CourseTransferDependency[]): Promise<null>;
}

/** A transfer another operation needs applied, at least up to `requiredRevision`. */
export interface CourseTransferDependency {
  streamId: string;
  requiredRevision: number;
  sourceId: UUIDType;
}

export type CourseTransferTargetOrDependency =
  | { targetId: UUIDType; dependency?: never }
  | { targetId?: never; dependency: CourseTransferDependency };

export type CourseTransferStreamRecord = typeof courseTransferStreams.$inferSelect;

export type CourseTransferOperationRecord = typeof courseTransferOperations.$inferSelect;

export type CourseTransferDependencyState =
  (typeof COURSE_TRANSFER_DEPENDENCY_STATES)[keyof typeof COURSE_TRANSFER_DEPENDENCY_STATES];

export type CourseTransferClaim =
  | { outcome: typeof COURSE_TRANSFER_CLAIM_OUTCOMES.LEASED; lease: CourseTransferLease }
  | { outcome: typeof COURSE_TRANSFER_CLAIM_OUTCOMES.ALREADY_APPLIED; targetId: string }
  | { outcome: typeof COURSE_TRANSFER_CLAIM_OUTCOMES.WAITING_FOR_DEPENDENCIES };

export interface CourseTransferRelationship {
  kind: CourseTransferKind;
  id: UUIDType;
  sourceTenantId: UUIDType;
  sourceId: UUIDType;
  targetTenantId: UUIDType;
  targetId: UUIDType | null;
  syncStatus: MasterCourseExportSyncStatus;
  lastSyncedAt: string | null;
}

export type CourseTransferRelationshipRef = Pick<
  CourseTransferRelationship,
  "kind" | "id" | "sourceTenantId" | "sourceId" | "targetTenantId"
>;

export interface CourseTransferSyncRequest {
  kind: CourseTransferKind;
  sourceId: UUIDType;
  relationships: Omit<CourseTransferRelationshipRef, "kind">[];
  triggerEventType: string;
}

export interface CourseTransferRelationshipPair {
  kind: CourseTransferKind;
  sourceTenantId: UUIDType;
  sourceId: UUIDType;
  targetTenantId: UUIDType;
}

export interface CourseTransferExportRequest extends CourseTransferRelationshipPair {
  actorId: UUIDType;
}

export interface CourseTransferExportResult {
  targetTenantId: UUIDType;
  queued: boolean;
  reason?: string;
  exportId?: UUIDType;
}

export interface CourseTransferJob extends CourseTransferRelationshipPair {
  exportId?: UUIDType;
  operationId?: string;
  payload: Record<string, unknown>;
}

export interface CourseTransferJobStatus {
  id: string;
  name: string;
  state: CourseTransferJobState;
  attemptsMade: number;
  failedReason: string | null;
}

export interface CourseTransferCourseDestination {
  tenantId: UUIDType;
  courseId: UUIDType;
}

export interface CourseTransferSyncPolicy {
  mode: typeof COURSE_TRANSFER_MODES.SYNC;
  exportId: UUIDType;
}

export interface CourseTransferArchiveSyncPolicy {
  mode: typeof COURSE_TRANSFER_MODES.ARCHIVE_SYNC;
  actorId: UUIDType;
  uploadedResourceIdsByFileKey?: ReadonlyMap<string, UUIDType>;
}

export interface CourseTransferDuplicatePolicy {
  mode: typeof COURSE_TRANSFER_MODES.DUPLICATE;
  actorId: UUIDType;
  targetCategoryId?: UUIDType;
  targetCurrency?: string;
  uploadedResourceIdsByFileKey?: ReadonlyMap<string, UUIDType>;
}

/** Copies a course's published version into its draft version, reusing its files. */
export interface CourseTransferVersionDraftPolicy {
  mode: typeof COURSE_TRANSFER_MODES.VERSION_DRAFT;
  actorId: UUIDType;
  draftVersionId: UUIDType;
}

export type CourseTransferPolicy =
  | CourseTransferSyncPolicy
  | CourseTransferArchiveSyncPolicy
  | CourseTransferDuplicatePolicy
  | CourseTransferVersionDraftPolicy;

export type CourseTransferContentCopyMode =
  | typeof COURSE_TRANSFER_MODES.DUPLICATE
  | typeof COURSE_TRANSFER_MODES.VERSION_DRAFT;

export interface CourseTransferContentCopy {
  mode: CourseTransferContentCopyMode;
  actorId: UUIDType;
  uploadedResourceIdsByFileKey?: ReadonlyMap<string, UUIDType>;
}

export interface CourseTransferCopyPublishedVersionIntoDraftInput {
  tenantId: UUIDType;
  courseId: UUIDType;
  policy: CourseTransferVersionDraftPolicy;
}

export type CourseTransferEntityMapScope =
  | { kind: typeof COURSE_TRANSFER_ENTITY_MAP_SCOPES.EXPORT; exportId: UUIDType }
  | { kind: typeof COURSE_TRANSFER_ENTITY_MAP_SCOPES.ARCHIVE_COURSE; courseId: UUIDType };

export interface CourseTransferCopyCourseInput {
  source: { tenantId: UUIDType; courseId: UUIDType };
  destination: CourseTransferCourseDestination;
  policy: CourseTransferDuplicatePolicy;
}

export interface CourseTransferSyncArchiveCourseInput {
  source: { tenantId: UUIDType; snapshot: SourceSnapshot };
  destination: CourseTransferCourseDestination;
  policy: CourseTransferArchiveSyncPolicy;
}

export interface CourseTransferPreparedArchiveCourseSync {
  preparedCourse: CourseTransferPreparedCourse;
  policy: CourseTransferArchiveSyncPolicy;
}

export interface CourseTransferCopyArchiveCourseInput {
  source: { tenantId: UUIDType; snapshot: SourceSnapshot };
  destination: CourseTransferCourseDestination;
  policy: Omit<CourseTransferDuplicatePolicy, "targetCategoryId">;
}

export interface CourseTransferPreparedArchiveCourseCopy {
  preparedCourse: CourseTransferPreparedCourse;
  policy: CourseTransferCopyArchiveCourseInput["policy"];
}

export interface CourseTransferCopyCourseResult {
  chapterMap: Map<UUIDType, UUIDType>;
  lessonMap: Map<UUIDType, UUIDType>;
}

export interface CourseTransferCopyContentResult extends CourseTransferCopyCourseResult {
  /** Every copied row's source ID mapped to the ID of its copy. */
  copiedIds: Map<UUIDType, UUIDType>;
}

export interface CourseTransferExportCandidatesQuery {
  kind: CourseTransferKind;
  sourceTenantId: UUIDType;
  sourceId: UUIDType;
  search?: string;
  page: number;
  perPage: number;
}

export interface CourseTransferExportCandidate {
  id: UUIDType;
  name: string;
  host: string;
  targetId: UUIDType | null;
  syncStatus: MasterCourseExportSyncStatus | null;
  lastSyncedAt: string | null;
  isExported: boolean;
}

export interface CourseTransferExportCandidatesPage {
  tenants: CourseTransferExportCandidate[];
  summary: { totalTenants: number; exportedCount: number; remainingCount: number };
  pagination: { totalItems: number; page: number; perPage: number };
}

export interface CourseTransferExportCandidatesSearch {
  search?: string;
  page?: number;
  perPage?: number;
}

export type TargetVersionSyncPlan =
  | {
      mode: typeof TARGET_VERSION_SYNC_MODES.IN_PLACE;
      sourceCourseVersionId: UUIDType | null;
    }
  | {
      mode: typeof TARGET_VERSION_SYNC_MODES.NEW_VERSION;
      sourceCourseVersionId: UUIDType;
      draftVersionId: UUIDType;
      previousMajor: number;
    };
