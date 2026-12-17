import { createHash } from "node:crypto";

import { FormatRegistry } from "@sinclair/typebox";
import { v5 as uuidv5, validate } from "uuid";

import {
  commonsCredit,
  CourseAuthoringApplicationService,
} from "./course-authoring-application.service";
import { courseAuthoringExportHash } from "./course-authoring-export-hash";
import producerQuizExport from "./fixtures/authoring-quiz-export.json";

import type { CourseAuthoringApplicationRepository } from "./course-authoring-application.repository";
import type { CourseAuthoringApplyService } from "./course-authoring-apply.service";
import type { CourseAuthoringContextService } from "./course-authoring-context.service";
import type { CourseAuthoringSessionService } from "./course-authoring-session.service";
import type { LumaService } from "./luma.service";
import type { FrozenAuthoringExport } from "./schema/course-authoring-application.schema";
import type { CurrentUserType } from "src/common/types/current-user.type";
import type { IngestionProcessingService } from "src/ingestion/services/ingestion-processing.service";
import type { QueueService } from "src/queue";
import type { S3Service } from "src/s3/s3.service";

// Ingestion is injected below; this unit suite does not load document parsers.
jest.mock("src/ingestion/services/ingestion-processing.service", () => ({
  IngestionProcessingService: jest.fn(),
}));

const courseId = "00000000-0000-4000-8000-000000000001";
const sessionId = "00000000-0000-4000-8000-000000000002";
const exportId = "00000000-0000-4000-8000-000000000003";
const assetId = "00000000-0000-4000-8000-000000000004";
const actor: CurrentUserType = {
  userId: courseId,
  tenantId: sessionId,
  email: "author@example.test",
  permissions: [],
  roleSlugs: [],
};

function setup() {
  const exported: FrozenAuthoringExport = {
    schemaVersion: 1,
    courseId,
    sessionId,
    exportId,
    language: "en",
    exportHash: "0".repeat(64),
    proposalIds: [assetId],
    operations: [],
    assets: [],
    createdAt: "2026-09-16T00:00:00Z",
  };
  const receipt = {
    applicationId: assetId,
    courseId,
    sessionId,
    exportId,
    exportHash: "",
    status: "applied" as const,
    appliedOperationIds: [],
    entityMappings: {},
    assetMappings: {},
  };
  const client = {
    authoring: {
      getExport: jest.fn().mockResolvedValue(exported),
      prepareExport: jest.fn().mockResolvedValue(exported),
      downloadAsset: jest.fn(),
      recordReceipt: jest.fn().mockResolvedValue(undefined),
    },
  };
  const findReceipt = jest.fn().mockResolvedValue(null);
  const recordStagedAsset = jest.fn();
  const uploadFile = jest.fn();
  const latestTerminalSessionReceipt = jest.fn().mockResolvedValue(null);
  const recordFailureOnce = jest.fn().mockImplementation(async (_claim, result) => result);
  const pendingSessionReceipts = jest.fn().mockResolvedValue([]);
  const enqueue = jest.fn().mockResolvedValue(undefined);
  const getJob = jest.fn().mockResolvedValue({
    data: { courseId, sessionId },
    getState: jest.fn().mockResolvedValue("waiting"),
  });
  const getQueue = jest.fn().mockReturnValue({ getJob });
  const applyPreparedExport = jest
    .fn()
    .mockImplementation(async () => ({ ...receipt, exportHash: exported.exportHash }));
  const prepareUnassignedDocument = jest.fn();
  const prepareUnassignedMentorContextDocument = jest.fn();
  const getContext = jest.fn();
  const getMentorContextLessons = jest.fn().mockResolvedValue([]);
  const getSession = jest.fn().mockResolvedValue({ courseId, sessionId, records: [] });
  const command = jest.fn().mockResolvedValue({
    commandId: assetId,
    hash: "command-hash",
    acceptedSequence: 4,
    workspaceRevision: 2,
    requestId: sessionId,
    taskIds: null,
    refreshId: null,
  });
  const get = jest.fn().mockResolvedValue({ courseId, sessionId });
  const getWithAccess = jest.fn(async () => ({
    draft: null,
    actor,
    snapshot: await getSession(),
  }));
  const service = new CourseAuthoringApplicationService(
    {
      get,
      getWithAccess,
      command,
    } as unknown as CourseAuthoringSessionService,
    {
      authorize: jest.fn().mockResolvedValue(actor),
      getContext,
      getMentorContextLessons,
    } as unknown as CourseAuthoringContextService,
    { getLumaClient: jest.fn().mockResolvedValue(client) } as unknown as LumaService,
    { enqueue, getQueue } as unknown as QueueService,
    {
      findReceipt,
      recordFailureOnce,
      latestTerminalSessionReceipt,
      pendingSessionReceipts,
      markDelivered: jest.fn(),
      recordStagedAsset,
    } as unknown as CourseAuthoringApplicationRepository,
    { applyPreparedExport } as unknown as CourseAuthoringApplyService,
    { uploadFile } as unknown as S3Service,
    {
      prepareUnassignedDocument,
      prepareUnassignedMentorContextDocument,
    } as unknown as IngestionProcessingService,
    {} as never,
    {} as never,
  );
  return {
    exported,
    receipt,
    client,
    findReceipt,
    recordFailureOnce,
    latestTerminalSessionReceipt,
    pendingSessionReceipts,
    enqueue,
    getJob,
    get,
    getWithAccess,
    applyPreparedExport,
    prepareUnassignedDocument,
    prepareUnassignedMentorContextDocument,
    getContext,
    getMentorContextLessons,
    getSession,
    uploadFile,
    command,
    service,
  };
}

beforeAll(() => FormatRegistry.Set("uuid", validate));

describe("Podcast apply readiness", () => {
  const operationId = "00000000-0000-4000-8000-000000000010";
  const chapterId = "00000000-0000-4000-8000-000000000011";
  const pending = {
    assetId,
    operationId,
    title: "Two voices",
  };
  const lesson = (description: string): FrozenAuthoringExport["operations"][number] => ({
    type: "lesson.create",
    operationId,
    targetId: operationId,
    chapterId,
    language: "en",
    baselineHash: null,
    dependencies: [],
    payload: { lessonType: "content", title: "Two voices", description },
  });
  const planned = {
    courseId,
    sessionId,
    records: [
      {
        id: operationId,
        kind: "proposal",
        payload: {
          id: assetId,
          assetRequests: [{ ...pending, purpose: "podcast", required: false }],
        },
      },
    ],
  };

  it("queues an omitted terminally failed podcast without its placement or asset", async () => {
    const test = setup();
    test.getSession.mockResolvedValue(planned);
    test.getJob.mockResolvedValueOnce(undefined);
    test.exported.operations = [lesson("<p>Lesson text.</p>")];
    test.exported.exportHash = courseAuthoringExportHash(test.exported);

    await test.service.enqueue(
      courseId,
      sessionId,
      { commandId: exportId, proposalIds: [assetId], omitOptionalAssetIds: [assetId] },
      actor,
    );
    expect(test.client.authoring.prepareExport).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({ omitOptionalAssetIds: [assetId] }),
      }),
    );
    expect(test.enqueue).toHaveBeenCalledWith(
      expect.anything(),
      "apply",
      expect.objectContaining({ omittedAssetIds: [assetId] }),
      expect.anything(),
    );

    await test.service.process({
      courseId,
      sessionId,
      exportId,
      actor,
      omittedAssetIds: [assetId],
    });
    expect(test.applyPreparedExport).toHaveBeenCalled();
    expect(test.client.authoring.downloadAsset).not.toHaveBeenCalled();
  });

  it.each([
    [
      "keeps its audio placement",
      `<audio data-node-type="audio" data-authoring-asset-id="${assetId}" src="authoring-asset:${assetId}"></audio>`,
      false,
      "courseAuthoring.errors.mediaInvalid",
    ],
    ["still ships its asset", "<p>Lesson text.</p>", true, "courseAuthoring.errors.mediaInvalid"],
  ])("rejects an omitted podcast that %s", async (_label, description, withAsset, error) => {
    const test = setup();
    test.getSession.mockResolvedValue(planned);
    test.exported.operations = [lesson(description)];
    if (withAsset)
      test.exported.assets = [
        {
          assetId,
          operationId,
          role: "podcast",
          mimeType: "audio/mpeg",
          byteSize: 10,
          revision: 1,
          required: true,
          sha256: "0".repeat(64),
        },
      ];

    await expect(
      test.service.enqueue(
        courseId,
        sessionId,
        { commandId: exportId, proposalIds: [assetId], omitOptionalAssetIds: [assetId] },
        actor,
      ),
    ).rejects.toThrow(error);
    expect(test.enqueue).not.toHaveBeenCalled();
  });

  it("rejects a frozen audio placement without a manifest before queueing", async () => {
    const test = setup();
    test.exported.operations = [
      lesson(
        `<audio data-node-type="audio" data-authoring-asset-id="${assetId}" src="authoring-asset:${assetId}"></audio>`,
      ),
    ];

    await expect(
      test.service.enqueue(
        courseId,
        sessionId,
        { commandId: exportId, proposalIds: [assetId] },
        actor,
      ),
    ).rejects.toThrow("courseAuthoring.errors.mediaInvalid");
    expect(test.enqueue).not.toHaveBeenCalled();
  });

  it("rejects a frozen export that stripped the planned podcast placement and its asset", async () => {
    const test = setup();
    test.getSession.mockResolvedValue(planned);
    test.exported.operations = [lesson("<p>Lesson text.</p>")];
    test.exported.exportHash = courseAuthoringExportHash(test.exported);

    await expect(test.service.process({ courseId, sessionId, exportId, actor })).rejects.toThrow(
      "courseAuthoring.errors.mediaInvalid",
    );
    expect(test.applyPreparedExport).not.toHaveBeenCalled();
    expect(test.client.authoring.downloadAsset).not.toHaveBeenCalled();
  });

  it.each([
    { deferred: [pending], error: "courseAuthoring.errors.mediaInProgress" },
    { deferred: "unknown", error: "courseAuthoring.errors.mediaInvalid" },
  ])(
    "rejects a nonempty or malformed legacy deferred podcast list",
    async ({ deferred, error }) => {
      const test = setup();
      test.client.authoring.prepareExport.mockResolvedValue({
        ...test.exported,
        deferredPodcasts: deferred,
      });

      await expect(
        test.service.enqueue(
          courseId,
          sessionId,
          { commandId: exportId, proposalIds: [assetId] },
          actor,
        ),
      ).rejects.toThrow(error);
      expect(test.enqueue).not.toHaveBeenCalled();
    },
  );
});

describe("CourseAuthoringApplicationService immutable preparation", () => {
  it("forwards the autonomous request fence to export preparation", async () => {
    const test = setup();
    await test.service.enqueue(
      courseId,
      sessionId,
      { commandId: assetId, proposalIds: [assetId] },
      actor,
      { requestId: sessionId, controlEpoch: 3 },
    );
    expect(test.client.authoring.prepareExport).toHaveBeenCalledWith({
      sessionId,
      request: expect.objectContaining({
        actorId: actor.userId,
        proposalIds: [assetId],
        autonomousRequestId: sessionId,
        autonomousControlEpoch: 3,
      }),
    });
    expect(test.client.authoring.prepareExport.mock.calls[0][0].request).not.toHaveProperty(
      "manualApply",
    );
    expect(test.getWithAccess).toHaveBeenCalledTimes(1);
    expect(test.get).not.toHaveBeenCalled();
  });

  it("uses the same autonomous export identity after another receipt is recorded", async () => {
    const test = setup();
    const input = { commandId: assetId, proposalIds: [assetId] };
    const fence = { requestId: sessionId, controlEpoch: 3 };
    await test.service.enqueue(courseId, sessionId, input, actor, fence);
    test.latestTerminalSessionReceipt.mockResolvedValue({ applicationId: exportId });
    await test.service.enqueue(courseId, sessionId, input, actor, fence);
    expect(test.client.authoring.prepareExport.mock.calls[0][0].request.commandId).toBe(
      test.client.authoring.prepareExport.mock.calls[1][0].request.commandId,
    );
  });

  it("does not queue an autonomous apply when the producer rejects the fence", async () => {
    const test = setup();
    test.client.authoring.prepareExport.mockRejectedValue({
      isAxiosError: true,
      response: { status: 409, data: { detail: "AUTHORING_AUTONOMOUS_FENCE_CHANGED" } },
    });
    await expect(
      test.service.enqueue(
        courseId,
        sessionId,
        { commandId: assetId, proposalIds: [assetId] },
        actor,
        { requestId: sessionId, controlEpoch: 3 },
      ),
    ).rejects.toThrow();
    expect(test.enqueue).not.toHaveBeenCalled();
  });
  it("stores final failure for receipt-only recovery and never applies native changes", async () => {
    const test = setup();
    test.exported.exportHash = courseAuthoringExportHash(test.exported);
    await test.service.recordTerminalFailure(
      { courseId, sessionId, exportId, actor },
      "courseAuthoring.errors.baselineChanged",
    );
    expect(test.recordFailureOnce).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: actor.tenantId, exportId }),
      expect.objectContaining({
        status: "conflict",
        appliedOperationIds: [],
        entityMappings: {},
        reason: "courseAuthoring.errors.baselineChanged",
      }),
    );
    expect(test.applyPreparedExport).not.toHaveBeenCalled();
    expect(test.enqueue).toHaveBeenCalledWith(
      "course-authoring-apply",
      "receipt",
      expect.objectContaining({ exportId }),
      expect.any(Object),
    );
  });
  it("never records failure after a native commit even when receipt delivery failed", async () => {
    const test = setup();
    test.findReceipt.mockResolvedValue(test.receipt);
    await test.service.recordTerminalFailure(
      { courseId, sessionId, exportId, actor },
      "transport unavailable",
    );
    expect(test.recordFailureOnce).not.toHaveBeenCalled();
    expect(test.applyPreparedExport).not.toHaveBeenCalled();
  });
  it.each([
    ["AUTHORING_CHAPTER_DEPENDENCY_UNREADY", "errors.missingDependency"],
    ["AUTHORING_DEPENDENCY_UNREADY", "errors.missingDependency"],
    ["AUTHORING_ASSET_NOT_READY", "errors.assetNotReady"],
    ["AUTHORING_PODCAST_NOT_READY", "review.podcastNotReady"],
    ["AUTHORING_MEDIA_IN_PROGRESS", "errors.mediaInProgress"],
    ["AUTHORING_MEDIA_RETRY_REQUIRED", "errors.mediaRetryRequired"],
    ["AUTHORING_MEDIA_FAILED", "errors.mediaFailed"],
    ["AUTHORING_MEDIA_INVALID", "errors.mediaInvalid"],
    ["AUTHORING_IMAGE_INSERT_ASSET_INVALID", "errors.mediaInvalid"],
    ["AUTHORING_PROPOSAL_NOT_ACCEPTED", "errors.proposalNotReady"],
    ["AUTHORING_PROPOSAL_NOT_READY", "errors.proposalNotReady"],
    ["AUTHORING_OPERATION_CONFLICT", "errors.invalidOperations"],
    ["AUTHORING_APPLICATION_PENDING", "errors.applicationInProgress"],
    ["AUTHORING_EXPORT_PENDING", "errors.applicationInProgress"],
    ["UNKNOWN_CONFLICT", "errors.invalidCommand"],
  ])("preserves the actionable export conflict %s", async (reason, message) => {
    const test = setup();
    test.client.authoring.prepareExport.mockRejectedValue({
      isAxiosError: true,
      response: { status: 409, data: { detail: reason } },
    });
    await expect(
      test.service.enqueue(
        courseId,
        sessionId,
        { commandId: assetId, proposalIds: [assetId] },
        actor,
      ),
    ).rejects.toThrow(`courseAuthoring.${message}`);
    expect(test.enqueue).not.toHaveBeenCalled();
  });
  it("retains the specific unsupported-language failure in application status", async () => {
    const test = setup();
    test.getJob.mockResolvedValue({
      data: { courseId, sessionId },
      getState: jest.fn().mockResolvedValue("failed"),
      failedReason: "adminCourseView.toast.languageNotSupported",
    });
    await expect(test.service.status(courseId, sessionId, exportId, actor)).resolves.toEqual({
      exportId,
      status: "failed",
      reason: "adminCourseView.toast.languageNotSupported",
    });
  });
  it("retains actionable Mentor rubric failures in application status", async () => {
    const test = setup();
    const reason = "adminCourseView.curriculum.lesson.aiJudge.validation.completeGuidanceRequired";
    test.getJob.mockResolvedValue({
      data: { courseId, sessionId },
      getState: jest.fn().mockResolvedValue("failed"),
      failedReason: reason,
    });
    await expect(test.service.status(courseId, sessionId, exportId, actor)).resolves.toEqual({
      exportId,
      status: "failed",
      reason,
    });
  });
  it("records ready-content acceptance without starting a second application path", async () => {
    const test = setup();
    const proposalId = "00000000-0000-4000-8000-000000000005";
    const input = {
      schemaVersion: 1 as const,
      commandId: assetId,
      action: "proposal.accept" as const,
      targetId: proposalId,
      expectedRevision: 2,
    };
    await test.service.command(courseId, sessionId, input, actor);

    expect(test.command).toHaveBeenCalledWith(courseId, sessionId, input, actor);
    expect(test.client.authoring.prepareExport).not.toHaveBeenCalled();
  });
  it("synchronizes committed mappings before preparing another export", async () => {
    const test = setup();
    test.pendingSessionReceipts.mockResolvedValue([
      { courseId, sessionId, exportId, exportHash: "a".repeat(64) },
    ]);
    await expect(
      test.service.enqueue(
        courseId,
        sessionId,
        { commandId: assetId, proposalIds: [assetId] },
        actor,
      ),
    ).rejects.toThrow("courseAuthoring.errors.receiptSynchronizationPending");
    expect(test.client.authoring.prepareExport).not.toHaveBeenCalled();
    expect(test.enqueue).toHaveBeenCalledWith(
      expect.any(String),
      "receipt",
      expect.objectContaining({ tenantId: actor.tenantId, exportId }),
      expect.objectContaining({ jobId: `receipt-${actor.tenantId}-${exportId}` }),
    );
    expect(test.applyPreparedExport).not.toHaveBeenCalled();
  });
  it("uses the proposal selection as the durable export key for repeated apply commands", async () => {
    const test = setup();
    const proposalId = "00000000-0000-4000-8000-000000000005";

    test.getJob.mockResolvedValueOnce(null);
    await test.service.enqueue(
      courseId,
      sessionId,
      { commandId: assetId, proposalIds: [proposalId] },
      actor,
    );
    await test.service.enqueue(
      courseId,
      sessionId,
      { commandId: "00000000-0000-4000-8000-000000000006", proposalIds: [proposalId] },
      actor,
    );

    const selectionId = uuidv5(
      JSON.stringify({ sessionId, proposalIds: [proposalId], omittedAssetIds: [] }),
      "d7c56648-dc67-4a51-9a91-c318311b10e7",
    );
    expect(test.client.authoring.prepareExport).toHaveBeenNthCalledWith(1, {
      sessionId,
      request: {
        commandId: selectionId,
        proposalIds: [proposalId],
        actorId: actor.userId,
        manualApply: true,
      },
    });
    expect(test.client.authoring.prepareExport).toHaveBeenNthCalledWith(2, {
      sessionId,
      request: {
        commandId: selectionId,
        proposalIds: [proposalId],
        actorId: actor.userId,
        manualApply: true,
      },
    });
    expect(test.enqueue).toHaveBeenNthCalledWith(
      1,
      expect.any(String),
      "apply",
      expect.objectContaining({ exportId }),
      expect.objectContaining({ jobId: `${actor.tenantId}-${exportId}` }),
    );
    expect(test.enqueue).toHaveBeenCalledTimes(1);
  });
  it("changes export identity when an optional asset is omitted", async () => {
    const test = setup();
    test.getJob.mockResolvedValueOnce(null);
    await test.service.enqueue(
      courseId,
      sessionId,
      { commandId: assetId, proposalIds: [assetId] },
      actor,
    );
    test.getJob.mockResolvedValueOnce(null);
    await test.service.enqueue(
      courseId,
      sessionId,
      { commandId: exportId, proposalIds: [assetId], omitOptionalAssetIds: [exportId] },
      actor,
    );
    const first = test.client.authoring.prepareExport.mock.calls[0][0].request.commandId;
    const second = test.client.authoring.prepareExport.mock.calls[1][0].request.commandId;
    expect(second).not.toBe(first);
    expect(test.client.authoring.prepareExport.mock.calls[1][0].request).toEqual(
      expect.objectContaining({ omitOptionalAssetIds: [exportId] }),
    );
  });
  it("requeues the original frozen selection after queue infrastructure fails", async () => {
    const test = setup();
    const input = { commandId: assetId, proposalIds: [assetId] };
    test.getJob.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    test.enqueue.mockRejectedValueOnce(new Error("queue unavailable"));
    await expect(test.service.enqueue(courseId, sessionId, input, actor)).rejects.toThrow(
      "queue unavailable",
    );
    await test.service.enqueue(courseId, sessionId, input, actor);
    expect(test.client.authoring.prepareExport.mock.calls[0][0]).toEqual(
      test.client.authoring.prepareExport.mock.calls[1][0],
    );
    expect(test.enqueue).toHaveBeenCalledTimes(2);
    expect(test.enqueue.mock.calls[1][2]).toEqual(
      expect.objectContaining({ courseId, sessionId, exportId }),
    );
  });
  it("rotates the immutable freeze identity only after a terminal outcome", async () => {
    const test = setup();
    await test.service.enqueue(
      courseId,
      sessionId,
      { commandId: assetId, proposalIds: [assetId] },
      actor,
    );
    const first = test.client.authoring.prepareExport.mock.calls[0][0].request.commandId;
    test.latestTerminalSessionReceipt.mockResolvedValue({ applicationId: "terminal-failure" });
    await test.service.enqueue(
      courseId,
      sessionId,
      { commandId: assetId, proposalIds: [assetId] },
      actor,
    );
    expect(test.client.authoring.prepareExport.mock.calls[1][0].request.commandId).not.toBe(first);
  });
  it("retires a failed export before a new assessment acknowledgement freeze", async () => {
    const test = setup();
    test.exported.exportHash = courseAuthoringExportHash(test.exported);
    const retry = jest.fn();
    test.getJob.mockResolvedValue({
      data: { courseId, sessionId, exportId, actor },
      failedReason: "courseAuthoring.errors.assessmentAttemptsAcknowledgementRequired",
      getState: jest.fn().mockResolvedValue("failed"),
      retry,
    });
    await expect(
      test.service.enqueue(
        courseId,
        sessionId,
        { commandId: assetId, proposalIds: [assetId], acknowledgeAssessmentChanges: true },
        actor,
      ),
    ).rejects.toThrow("courseAuthoring.errors.receiptSynchronizationPending");
    expect(test.recordFailureOnce).toHaveBeenCalled();
    expect(retry).not.toHaveBeenCalled();
  });
  it("applies a Python-produced quiz export with materialized defaults and matching hash", async () => {
    const test = setup();
    Object.assign(test.exported, producerQuizExport);
    expect(courseAuthoringExportHash(test.exported)).toBe(producerQuizExport.exportHash);
    await test.service.process({ courseId, sessionId, exportId, actor });
    expect(test.applyPreparedExport).toHaveBeenCalled();
    expect(test.client.authoring.recordReceipt).toHaveBeenCalled();
  });
  it("preserves the hash mismatch diagnosis when recording a terminal failure", async () => {
    const test = setup();
    await expect(
      test.service.recordTerminalFailure(
        { courseId, sessionId, exportId, actor },
        "courseAuthoring.errors.exportHashMismatch",
      ),
    ).rejects.toThrow("courseAuthoring.errors.exportHashMismatch");
    expect(test.recordFailureOnce).not.toHaveBeenCalled();
    expect(test.client.authoring.recordReceipt).not.toHaveBeenCalled();
  });
  it("rejects a mismatched export identity before recording a terminal failure", async () => {
    const test = setup();
    test.exported.sessionId = assetId;
    test.exported.exportHash = courseAuthoringExportHash(test.exported);
    await expect(
      test.service.recordTerminalFailure(
        { courseId, sessionId, exportId, actor },
        "courseAuthoring.errors.applicationFailed",
      ),
    ).rejects.toThrow("courseAuthoring.errors.invalidServiceResponse");
    expect(test.recordFailureOnce).not.toHaveBeenCalled();
    expect(test.client.authoring.recordReceipt).not.toHaveBeenCalled();
  });
  it("rejects another frozen export before asset work or native writes", async () => {
    const test = setup();
    test.exported.exportId = assetId;
    test.exported.exportHash = courseAuthoringExportHash(test.exported);
    await expect(test.service.process({ courseId, sessionId, exportId, actor })).rejects.toThrow(
      "courseAuthoring.errors.invalidServiceResponse",
    );
    expect(test.client.authoring.downloadAsset).not.toHaveBeenCalled();
    expect(test.applyPreparedExport).not.toHaveBeenCalled();
    expect(test.client.authoring.recordReceipt).not.toHaveBeenCalled();
  });
  it("does not report another session's committed export as applied", async () => {
    const test = setup();
    test.findReceipt.mockResolvedValue({ ...test.receipt, sessionId: assetId });
    await expect(test.service.status(courseId, sessionId, exportId, actor)).rejects.toThrow(
      "courseAuthoring.errors.applicationNotFound",
    );
  });
  it("rejects a modified export before asset work or content application", async () => {
    const test = setup();
    await expect(test.service.process({ courseId, sessionId, exportId, actor })).rejects.toThrow(
      "courseAuthoring.errors.exportHashMismatch",
    );
    expect(test.client.authoring.downloadAsset).not.toHaveBeenCalled();
    expect(test.applyPreparedExport).not.toHaveBeenCalled();
  });
  it("reconciles a committed receipt without repeating content or paid preparation", async () => {
    const test = setup();
    test.exported.exportHash = courseAuthoringExportHash(test.exported);
    test.findReceipt.mockResolvedValue({ ...test.receipt, exportHash: test.exported.exportHash });
    await test.service.process({ courseId, sessionId, exportId, actor });
    expect(test.applyPreparedExport).not.toHaveBeenCalled();
    expect(test.client.authoring.downloadAsset).not.toHaveBeenCalled();
    expect(test.prepareUnassignedDocument).not.toHaveBeenCalled();
    expect(test.client.authoring.recordReceipt).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId,
        receipt: expect.objectContaining({ exportId, status: "applied" }),
      }),
    );
  });
  it("binds a normalized image to the original upload checksum through its source version", async () => {
    const test = setup();
    const bytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
      "base64",
    );
    const checksum = "a".repeat(64);
    test.getSession.mockResolvedValue({
      courseId,
      sessionId,
      records: [
        { kind: "source", payload: { sourceVersionId: exportId, mediaType: "image/png", checksum } },
      ],
    });
    test.exported.assets = [
      {
        assetId,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        mimeType: "image/png",
        byteSize: bytes.length,
        revision: 1,
        required: true,
        role: "visual",
        sourceVersionId: exportId,
      },
    ];
    test.exported.exportHash = courseAuthoringExportHash(test.exported);
    test.client.authoring.downloadAsset.mockResolvedValue({ assetId, revision: 1, bytes });
    await test.service.process({ courseId, sessionId, exportId, actor });
    expect(test.applyPreparedExport).toHaveBeenCalledWith(
      expect.objectContaining({ sourceImages: { [assetId]: { checksum, filename: undefined } } }),
      actor,
    );
  });

  it("stores visual SVG assets as rasterized WebP instead of the producer's raw SVG", async () => {
    const test = setup();
    const bytes = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><script>alert(1)</script></svg>',
    );
    test.exported.assets = [
      {
        assetId,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        mimeType: "image/svg+xml",
        byteSize: bytes.length,
        revision: 1,
        required: true,
        role: "visual",
      },
    ];
    test.exported.exportHash = courseAuthoringExportHash(test.exported);
    test.client.authoring.downloadAsset.mockResolvedValue({ assetId, revision: 1, bytes });

    await test.service.process({ courseId, sessionId, exportId, actor }).catch(() => undefined);

    expect(test.uploadFile).toHaveBeenCalledTimes(1);
    const [storedBytes, , storedType] = test.uploadFile.mock.calls[0] as [Buffer, string, string];
    expect(storedType).toBe("image/webp");
    expect(storedBytes.includes("script")).toBe(false);
  });

  it("does not ingest mentor material bound to another operation", async () => {
    const test = setup();
    const bytes = Buffer.from("Permitted material");
    test.exported.assets = [
      {
        assetId,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        mimeType: "text/plain",
        byteSize: bytes.length,
        revision: 1,
        required: true,
        role: "mentor_context",
        sourceVersionId: assetId,
        operationId: assetId,
        sectionIds: [],
      },
    ];
    test.exported.exportHash = courseAuthoringExportHash(test.exported);
    test.client.authoring.downloadAsset.mockResolvedValue({ assetId, revision: 1, bytes });
    await expect(test.service.process({ courseId, sessionId, exportId, actor })).rejects.toThrow(
      "courseAuthoring.errors.invalidMentorMaterial",
    );
    expect(test.prepareUnassignedDocument).not.toHaveBeenCalled();
    expect(test.applyPreparedExport).not.toHaveBeenCalled();
    expect(test.client.authoring.downloadAsset).toHaveBeenCalledWith(
      expect.objectContaining({ maxBytes: bytes.length, revision: 1 }),
    );
  });

  it.each([false, true, "pl"] as const)("prepares Mentor context (%s)", async (mode) => {
    const targeted = mode === true;
    const language = mode === "pl" ? "pl" : "en";
    const test = setup();
    const contentOperationId = "00000000-0000-4000-8000-000000000010";
    const mentorOperationId = "00000000-0000-4000-8000-000000000011";
    const preparedDocumentId = "00000000-0000-4000-8000-000000000012";
    test.exported.operations = [
      {
        type: "lesson.create",
        operationId: contentOperationId,
        targetId: "00000000-0000-4000-8000-000000000013",
        chapterId: "00000000-0000-4000-8000-000000000014",
        language: "en",
        baselineHash: null,
        dependencies: [],
        displayOrder: 0,
        payload: {
          lessonType: "content",
          title: "Generated lesson",
          description: "<p>Generated course context.</p>",
        },
      },
      {
        type: "lesson.create",
        operationId: mentorOperationId,
        targetId: "00000000-0000-4000-8000-000000000015",
        chapterId: "00000000-0000-4000-8000-000000000014",
        language,
        baselineHash: null,
        dependencies: [],
        displayOrder: 1,
        payload: {
          lessonType: "ai_mentor",
          title: "Course coach",
          description: "Practice the course skills.",
          name: "Course coach",
          configurationType: "teacher",
          configuration: {
            taskGoal: "Apply course skills.",
            openingInstruction: null,
            additionalInstructions: null,
            expertise: "Course content",
            contentScope: "The current course",
            teachingStyle: "guided_discovery",
            feedbackGuidance: null,
          },
          judgeConfiguration: {
            taskGoal: "Assess application of course skills.",
            passingThresholdPercent: 70,
            criteria: [
              {
                ref: "C1",
                title: "Applies the material",
                expectedBehavior: "Uses the course lesson content.",
                maxScore: 5,
                scoreGuidance: [
                  { score: 5, description: "Applies the lesson accurately.", example: null },
                ],
              },
            ],
            blockingErrors: [],
          },
          sourceVersionIds: [],
          avatarAssetId: null,
          preparedResourceIds: [],
        },
      },
    ];
    test.getMentorContextLessons.mockResolvedValue([
      {
        id: "00000000-0000-4000-8000-000000000016",
        chapterId: "00000000-0000-4000-8000-000000000014",
        chapterTitle: "Existing chapter",
        title: "Existing lesson",
        description: "<p>Existing course context.</p>",
      },
    ]);
    test.prepareUnassignedMentorContextDocument.mockResolvedValue(preparedDocumentId);
    if (targeted) {
      const bytes = Buffer.from("# Relevant knowledge\nOnly the selected scenario facts.");
      test.exported.assets = [
        {
          assetId,
          revision: 1,
          required: true,
          role: "mentor_context",
          operationId: mentorOperationId,
          mimeType: "text/plain",
          byteSize: bytes.length,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        },
      ];
      test.client.authoring.downloadAsset.mockResolvedValue({ assetId, revision: 1, bytes });
    }
    test.exported.exportHash = courseAuthoringExportHash(test.exported);

    await test.service.process({ courseId, sessionId, exportId, actor });

    if (targeted) expect(test.getMentorContextLessons).not.toHaveBeenCalled();
    else expect(test.getMentorContextLessons).toHaveBeenCalledWith(courseId, language, actor);
    expect(test.prepareUnassignedMentorContextDocument).toHaveBeenCalledTimes(1);
    const file = test.prepareUnassignedMentorContextDocument.mock
      .calls[0][0] as Express.Multer.File;
    const contextText = file.buffer.toString("utf8");
    expect(file.mimetype).toBe("text/plain");
    if (targeted) {
      expect(contextText).toContain("Only the selected scenario facts.");
      expect(contextText).not.toContain("Existing course context.");
      expect(test.prepareUnassignedDocument).not.toHaveBeenCalled();
    } else {
      expect(contextText).toContain("Existing course context.");
      if (language === "en") expect(contextText).toContain("Generated course context.");
      else expect(contextText).not.toContain("Generated course context.");
    }
    expect(test.applyPreparedExport).toHaveBeenCalledWith(
      expect.objectContaining({
        preparedDocumentIds: {
          [`${mentorOperationId}:${targeted ? "targeted-context" : "course-context"}`]: [
            preparedDocumentId,
          ],
        },
      }),
      actor,
    );
  });

  it("does not apply or record a receipt when course-context preparation fails", async () => {
    const test = setup();
    test.exported.operations = [
      {
        type: "lesson.create",
        operationId: "00000000-0000-4000-8000-000000000030",
        targetId: "00000000-0000-4000-8000-000000000031",
        chapterId: "00000000-0000-4000-8000-000000000032",
        language: "en",
        baselineHash: null,
        dependencies: [],
        displayOrder: 0,
        payload: {
          lessonType: "ai_mentor",
          title: "Course coach",
          description: "Practice the course skills.",
          name: "Course coach",
          configurationType: "teacher",
          configuration: {
            taskGoal: "Apply course skills.",
            openingInstruction: null,
            additionalInstructions: null,
            expertise: "Course content",
            contentScope: "The current course",
            teachingStyle: "guided_discovery",
            feedbackGuidance: null,
          },
          judgeConfiguration: {
            taskGoal: "Assess application of course skills.",
            passingThresholdPercent: 70,
            criteria: [
              {
                ref: "C1",
                title: "Applies the material",
                expectedBehavior: "Uses the course lesson content.",
                maxScore: 5,
                scoreGuidance: [
                  { score: 5, description: "Applies the lesson accurately.", example: null },
                ],
              },
            ],
            blockingErrors: [],
          },
          sourceVersionIds: [],
          avatarAssetId: null,
          preparedResourceIds: [],
        },
      },
    ];
    test.getMentorContextLessons.mockResolvedValue([
      {
        id: "00000000-0000-4000-8000-000000000033",
        chapterId: "00000000-0000-4000-8000-000000000032",
        chapterTitle: "Existing chapter",
        title: "Existing lesson",
        description: "<p>Existing course context.</p>",
      },
    ]);
    const preparationError = new Error("embedding preparation failed");
    test.prepareUnassignedMentorContextDocument.mockRejectedValue(preparationError);
    test.exported.exportHash = courseAuthoringExportHash(test.exported);

    await expect(test.service.process({ courseId, sessionId, exportId, actor })).rejects.toThrow(
      preparationError,
    );

    expect(test.applyPreparedExport).not.toHaveBeenCalled();
    expect(test.client.authoring.recordReceipt).not.toHaveBeenCalled();
  });
});

it("only separates the credit strip on intact Commons BY4 imports", () => {
  const file = Buffer.alloc(24);
  file.write("89504e470d0a1a0a", 0, "hex");
  file.writeUInt32BE(800, 16);
  file.writeUInt32BE(744, 20);
  const original = "CommonsBY4-123-800-600-744-abcdef123456.png";
  expect(commonsCredit(original, file)).toBe("123-800-600-744");
  expect(commonsCredit("Commons-123-abcdef123456.png", file)).toBeUndefined();
  expect(commonsCredit(undefined, file)).toBeUndefined();
  file.writeUInt32BE(600, 20);
  expect(commonsCredit(original, file)).toBeUndefined();
});
