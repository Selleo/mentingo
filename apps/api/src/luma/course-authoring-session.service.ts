/** Authorizes and proxies session, command, source, and asset operations to the authoring service. */
import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  GoneException,
  ConflictException,
  NotFoundException,
  Injectable,
  Logger,
} from "@nestjs/common";
import { ALLOWED_LESSON_IMAGE_FILE_TYPES, PERMISSIONS, hasPermission } from "@repo/shared";
import { Value } from "@sinclair/typebox/value";
import { isAxiosError } from "axios";

import {
  AiPersonReferencesService,
  personTokens,
} from "src/ai/person-references/ai-person-references.service";
import { AssistantService } from "src/assistant/assistant.service";
import { CourseVersionLifecycleService } from "src/course-versions/course-version-lifecycle.service";
import { FileGuard } from "src/file/guards/file.guard";

import { CourseAuthoringBackgroundService } from "./course-authoring-background.service";
import { CourseAuthoringContextBridgeService } from "./course-authoring-context-bridge.service";
import { CourseAuthoringContextService } from "./course-authoring-context.service";
import { CourseAuthoringDraftContextService } from "./course-authoring-draft-context.service";
import { CourseAuthoringDraftRepository } from "./course-authoring-draft.repository";
import { toWireAuthoringOperation } from "./course-authoring-operation.mapper";
import { LumaService } from "./luma.service";
import { authoringSourceUploadResponseSchema } from "./schema/course-authoring-application.schema";
import {
  authoringSessionSchema,
  authoringSessionPageSchema,
  authoringCommandReceiptSchema,
  authoringEventsSchema,
  authoringTurnHistorySchema,
} from "./schema/course-authoring-session.schema";

import type { CourseAuthoringSessionAccessOptions } from "./course-authoring.types";
import type {
  AuthoringCommandBody,
  AuthoringSessionListQuery,
  CreateAuthoringSessionBody,
  AuthoringSessionSummary,
} from "./schema/course-authoring-session.schema";
import type { AuthoringCourseContext } from "./schema/course-authoring.schema";
import type { Static, TSchema } from "@sinclair/typebox";
import type { Pagination, UUIDType } from "src/common";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
/** Owns authorization, schema validation, and producer calls for one authoring session. */
export class CourseAuthoringSessionService {
  private readonly logger = new Logger(CourseAuthoringSessionService.name);

  /** Injects the producer client and Core context authorizer. */
  constructor(
    private readonly lumaService: LumaService,
    private readonly context: CourseAuthoringContextService,
    private readonly contextBridge: CourseAuthoringContextBridgeService,
    private readonly draftContext: CourseAuthoringDraftContextService,
    private readonly drafts: CourseAuthoringDraftRepository,
    private readonly people: AiPersonReferencesService,
    private readonly assistant: AssistantService,
    private readonly courseVersionLifecycleService: CourseVersionLifecycleService,
    private readonly background: CourseAuthoringBackgroundService,
  ) {}

  private async courseHandoff(input: CreateAuthoringSessionBody, actor: CurrentUserType) {
    if (Boolean(input.threadId) !== Boolean(input.messageId))
      throw new BadRequestException("creator.invalidRequest");
    if (input.threadId && input.messageId)
      return this.assistant.getCourseHandoff(actor, input.threadId, input.messageId);
  }

  private async openingPersonRefs(
    actor: CurrentUserType,
    input: CreateAuthoringSessionBody,
    history?: { text: string }[],
  ) {
    const inherited = personTokens((history ?? []).map((turn) => turn.text).join("\n"));
    if (input.threadId && inherited.length)
      await this.people.validateText(actor, "assistant", input.threadId, inherited.join(" "));
    return inherited;
  }

  private async bindPeople(
    actor: CurrentUserType,
    sessionId: string,
    input: CreateAuthoringSessionBody,
    history?: { text: string }[],
  ) {
    await this.people.adopt(actor, "courses", sessionId, input.personScopeId);
    if (input.threadId && history)
      await this.people.inherit(
        actor,
        "courses",
        sessionId,
        input.threadId,
        history.map((turn) => turn.text).join("\n"),
      );
  }

  /** Prepares identities and native context before creating a durable authoring session. */
  async open(courseId: UUIDType, input: CreateAuthoringSessionBody, actor: CurrentUserType) {
    const handoff = await this.courseHandoff(input, actor);
    await this.context.prepareBlockIdentities(courseId, input.language, actor);
    const courseContext = await this.context.getContext(
      courseId,
      { language: input.language },
      actor,
    );
    const personRefs = await this.openingPersonRefs(actor, input, handoff?.history);
    const context = personRefs.length ? { ...courseContext, personRefs } : courseContext;
    const client = await this.lumaService.getLumaClient();
    const session = this.validateSession(
      await this.call(() =>
        client.authoring.createSession({
          commandId: input.commandId,
          courseId,
          actorId: actor.userId,
          language: input.language,
          context,
        }),
      ),
    );
    if (session.courseId !== courseId)
      throw new BadGatewayException("courseAuthoring.errors.invalidServiceResponse");
    await this.bindPeople(actor, session.sessionId, input, handoff?.history);
    await this.contextBridge.bind({
      tenantId: actor.tenantId,
      courseId,
      sessionId: session.sessionId,
      actorId: actor.userId,
      language: session.language,
      cursorSequence: session.snapshotSequence,
      deliveryBindingId: this.lumaService.bindingFor?.(client, session.sessionId),
    });
    return session;
  }

  /** Allocates a private placeholder and binds it to one producer session. */
  async openDraft(input: CreateAuthoringSessionBody, actor: CurrentUserType) {
    const currentActor = await this.draftContext.authorize(actor);
    const handoff = await this.courseHandoff(input, currentActor);
    const draft = await this.drafts.open({
      tenantId: actor.tenantId,
      ownerId: actor.userId,
      creationCommandId: input.commandId,
    });
    if (draft.expiredAt) throw new GoneException("courseAuthoring.draft.expired");
    if (draft.lumaSessionId) {
      await this.bindPeople(currentActor, draft.lumaSessionId, input, handoff?.history);
      return this.get(draft.id, draft.lumaSessionId, currentActor);
    }
    const personRefs = await this.openingPersonRefs(currentActor, input, handoff?.history);
    const [categories, tenantPalette] = await Promise.all([
      this.draftContext.categories(actor.tenantId),
      this.draftContext.tenantPalette(actor.tenantId),
    ]);
    const client = await this.lumaService.getLumaClient();
    const session = this.validateSession(
      await this.call(() =>
        client.authoring.createSession({
          commandId: input.commandId,
          courseId: draft.id,
          actorId: actor.userId,
          language: input.language,
          context: {
            draftCourse: true,
            ...(personRefs.length ? { personRefs } : {}),
            courseId: draft.id,
            language: input.language,
            categories,
            tenantPalette,
            canCreateCategory: hasPermission(currentActor.permissions, PERMISSIONS.CATEGORY_MANAGE),
          },
        }),
      ),
    );
    if (session.courseId !== draft.id)
      throw new BadGatewayException("courseAuthoring.errors.invalidServiceResponse");
    await this.bindPeople(currentActor, session.sessionId, input, handoff?.history);
    const deliveryBindingId = this.lumaService.bindingFor?.(client, session.sessionId);
    await this.drafts.bindSession(
      actor.tenantId,
      draft.id,
      session.sessionId,
      ...(deliveryBindingId ? [deliveryBindingId] : []),
    );
    return session;
  }

  /** Applies owner checks to a placeholder and course-editor checks to a native course. */
  async authorizeAccess(
    courseId: UUIDType,
    sessionId: UUIDType,
    actor: CurrentUserType,
    options: CourseAuthoringSessionAccessOptions = {},
  ) {
    const access = await this.draftContext.access(
      courseId,
      sessionId,
      actor,
      options.refreshDraftActivity,
    );
    if (!access) {
      const currentActor = await this.context.authorize(courseId, actor);
      return { draft: null, actor: currentActor };
    }
    if (access.draft.courseId) {
      try {
        await this.context.assertCourseAccess(access.draft.courseId, access.actor);
      } catch (error) {
        if (options.reportDraftCompletion && error instanceof ForbiddenException)
          throw new ForbiddenException("courseAuthoring.draft.courseCreated");
        throw error;
      }
    }
    return access;
  }

  /** Lists one server-filtered, offset-paginated page of authorized course conversations in Luma's stable activity order. */
  async list(
    courseId: UUIDType,
    actor: CurrentUserType,
    query: AuthoringSessionListQuery,
  ): Promise<{ data: AuthoringSessionSummary[]; pagination: Pagination }> {
    await this.context.authorize(courseId, actor);
    const client = await this.lumaService.getLumaClient();
    const result = this.validate(
      authoringSessionPageSchema,
      await this.call(() =>
        client.authoring.listSessions({
          courseId,
          keyword: query.keyword,
          page: query.page,
          perPage: query.perPage,
        }),
      ),
    );

    return {
      data: result.sessions,
      pagination: { totalItems: result.total, page: result.page, perPage: result.perPage },
    };
  }

  /** Loads a session after rechecking tenant and course access. */
  async get(
    courseId: UUIDType,
    sessionId: UUIDType,
    actor: CurrentUserType,
    options?: CourseAuthoringSessionAccessOptions,
  ) {
    const { snapshot } = await this.getWithAccess(courseId, sessionId, actor, options);
    return snapshot;
  }

  /** Loads the bound producer snapshot and keeps the authorization result for the same operation. */
  async getWithAccess(
    courseId: UUIDType,
    sessionId: UUIDType,
    actor: CurrentUserType,
    options?: CourseAuthoringSessionAccessOptions,
  ) {
    const access = await this.authorizeAccess(courseId, sessionId, actor, options);
    const { draft } = access;
    const client = await this.lumaService.getLumaClient();
    const snapshot = this.validateSession(
      await this.call(() => client.authoring.getSession({ sessionId })),
    );
    if (snapshot.courseId !== courseId && snapshot.courseId !== draft?.courseId)
      throw new ForbiddenException("common.toast.noAccess");
    if (draft && snapshot.status === "discarded")
      throw new GoneException("courseAuthoring.draft.expired");
    if (snapshot.sessionId !== sessionId)
      throw new BadGatewayException("courseAuthoring.errors.invalidServiceResponse");
    return { ...access, snapshot };
  }

  /** Loads an older turn page after the same course-editor authorization as the snapshot. */
  async olderTurns(
    courseId: UUIDType,
    sessionId: UUIDType,
    beforeRequestId: UUIDType,
    actor: CurrentUserType,
  ) {
    const { draft } = await this.authorizeAccess(courseId, sessionId, actor);
    const client = await this.lumaService.getLumaClient();
    const page = this.validate(
      authoringTurnHistorySchema,
      await this.call(() => client.authoring.getOlderTurns({ sessionId, beforeRequestId })),
    );
    if (page.courseId !== courseId && page.courseId !== draft?.courseId)
      throw new ForbiddenException("common.toast.noAccess");
    return page;
  }

  /** Reads the bounded durable event window used by websocket recovery. */
  async events(
    courseId: UUIDType,
    sessionId: UUIDType,
    afterSequence: number,
    actor: CurrentUserType,
  ) {
    await this.get(courseId, sessionId, actor);
    const client = await this.lumaService.getLumaClient();
    return this.validate(
      authoringEventsSchema.properties.data,
      await this.call(() => client.authoring.getEvents({ sessionId, afterSequence, limit: 100 })),
    );
  }

  /** Revalidates targets and baselines before forwarding a workspace command. */
  async command(
    courseId: UUIDType,
    sessionId: UUIDType,
    input: AuthoringCommandBody,
    actor: CurrentUserType,
  ) {
    const access = await this.getWithAccess(courseId, sessionId, actor);
    await this.people.adopt(access.actor, "courses", sessionId);
    await this.people.validateText(access.actor, "courses", sessionId, JSON.stringify(input));
    const { snapshot } = access;
    if (access.draft?.courseId)
      throw new ConflictException("courseAuthoring.errors.invalidSession");
    if (access.draft && "request" in input && input.request?.targets.length)
      throw new BadRequestException("courseAuthoring.errors.targetOutsideCourse");
    let request:
      | (NonNullable<
          Exclude<
            AuthoringCommandBody,
            { action: "proposal.review" | "proposal.regenerate.batch" }
          >["request"]
        > & {
          context?: AuthoringCourseContext;
        })
      | undefined = undefined;
    if (access.draft && "request" in input && input.request) {
      request = { ...input.request, targets: [] };
    } else if ("request" in input && input.request) {
      await this.startCourseDraftBeforeRequest(courseId, input.request.targets.length > 0, actor);
      const selectedLessonIds = input.request.targets
        .filter((target) => ["lesson", "block", "question"].includes(target.kind))
        .map((target) => target.targetId);
      await this.context.prepareBlockIdentities(
        courseId,
        snapshot.language,
        actor,
        // Conversational requests resolve their targets later. Prepare the course
        // before capturing its baseline so the detail callback does not change it.
        input.request.targets.length ? selectedLessonIds : undefined,
      );
      const context = await this.context.getContext(
        courseId,
        {
          language: snapshot.language,
          lessonIds: input.request.targets
            .filter(
              (target) =>
                target.kind === "lesson" || target.kind === "block" || target.kind === "question",
            )
            .map((target) => target.targetId),
        },
        actor,
        input.request.targets
          .filter((target) => target.kind === "chapter")
          .map((target) => target.targetId),
      );
      const allowed = new Set([
        courseId,
        ...context.chapters.flatMap((chapter) => [
          chapter.id,
          ...chapter.lessons.map((lesson) => lesson.id),
        ]),
      ]);
      if (
        input.request.targets.some(
          (target) => !allowed.has(target.targetId) || target.language !== snapshot.language,
        )
      ) {
        throw new BadRequestException("courseAuthoring.errors.targetOutsideCourse");
      }
      const targets = input.request.targets.map((target) => {
        const chapter = context.chapters.find((entry) => entry.id === target.targetId);
        const lesson = context.chapters
          .flatMap((entry) => entry.lessons)
          .find((entry) => entry.id === target.targetId);
        if (
          (target.kind === "course" && target.targetId !== courseId) ||
          (target.kind === "chapter" && !chapter) ||
          (["lesson", "block", "question"].includes(target.kind) && !lesson)
        ) {
          throw new BadRequestException("courseAuthoring.errors.targetOutsideCourse");
        }
        if (
          target.kind === "block" &&
          (!target.blockIds.length ||
            target.blockIds.some((id) => !lesson?.blocks?.some((block) => block.id === id)))
        ) {
          throw new BadRequestException("courseAuthoring.errors.blockNotFound");
        }
        if (
          target.kind === "question" &&
          (!target.questionIds?.length ||
            target.questionIds.some(
              (id) => !lesson?.quiz?.questions.some((question) => question.id === id),
            ))
        )
          throw new BadRequestException("courseAuthoring.errors.questionNotFound");
        return {
          ...target,
          baselineHash: lesson?.baselineHash ?? chapter?.baselineHash ?? context.baselineHash,
        };
      });
      request = { ...input.request, targets, context };
    }
    const client = await this.lumaService.getLumaClient();
    const personRefs = (await this.people.list(access.actor, "courses", sessionId)).map(
      (person) => person.ref,
    );
    const wireCommand = {
      ...input,
      personRefs,
      request,
      operations:
        "operations" in input ? input.operations?.map(toWireAuthoringOperation) : undefined,
      actorId: actor.userId,
    };
    const receipt = this.validate(
      authoringCommandReceiptSchema.properties.data,
      await this.call(() =>
        client.authoring.sendCommand({
          sessionId,
          command: wireCommand as Parameters<typeof client.authoring.sendCommand>[0]["command"],
        }),
      ),
    );
    if (
      receipt.requestId &&
      [
        "request.create",
        "question.answer",
        "session.resume",
        "task.retry",
        "proposal.regenerate",
        "proposal.regenerate.batch",
        "asset.retry_submission",
      ].includes(input.action)
    ) {
      this.background.follow({
        tenantId: actor.tenantId,
        courseId,
        sessionId,
        ownerId: actor.userId,
        requestId: receipt.requestId,
        afterSequence: snapshot.snapshotSequence,
      });
    }
    return receipt;
  }

  /**
   * A request may change content, so once learners have started the current version it moves the
   * course to its draft first. Targets picked before that point at the published version and have
   * to be picked again in the draft.
   */
  private async startCourseDraftBeforeRequest(
    courseId: UUIDType,
    hasTargets: boolean,
    actor: CurrentUserType,
  ) {
    const draftStarted = await this.courseVersionLifecycleService.startDraftIfRequired(
      courseId,
      actor,
    );

    if (draftStarted && hasTargets) {
      throw new ConflictException("courseVersion.errors.draftStartedSelectAgain");
    }
  }

  /** Uploads one source file after confirming the session belongs to the course. */
  async uploadSource(
    courseId: UUIDType,
    sessionId: UUIDType,
    commandId: UUIDType,
    file: Express.Multer.File,
    actor: CurrentUserType,
  ) {
    await this.get(courseId, sessionId, actor);
    const client = await this.lumaService.getLumaClient();
    const result = await this.call(() =>
      client.authoring.uploadSource({
        sessionId,
        commandId,
        file: new File([file.buffer], file.originalname, { type: file.mimetype }),
      }),
    );
    return this.validate(authoringSourceUploadResponseSchema.properties.data, result);
  }

  /** Downloads and content-sniffs a bounded image preview for the authorized session. */
  async previewAsset(
    courseId: UUIDType,
    sessionId: UUIDType,
    assetId: UUIDType,
    revision: number,
    actor: CurrentUserType,
  ) {
    await this.get(courseId, sessionId, actor);
    const client = await this.lumaService.getLumaClient();
    const downloaded = await this.call(() =>
      client.authoring.downloadAsset({ sessionId, assetId, revision, maxBytes: 32 * 1024 * 1024 }),
    );
    const bytes = Buffer.from(downloaded.bytes);
    const detected = await FileGuard.getFileType(bytes);
    if (
      !detected ||
      (!ALLOWED_LESSON_IMAGE_FILE_TYPES.includes(detected.mime) && detected.mime !== "audio/mpeg")
    )
      throw new BadRequestException("courseAuthoring.errors.assetPreviewUnsupported");
    return { bytes, mimeType: detected.mime };
  }

  private validateSession(value: unknown): Static<typeof authoringSessionSchema> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return this.validate(authoringSessionSchema, value);
    }
    const {
      usage: _usage,
      pendingWork: _pendingWork,
      ...snapshot
    } = value as Record<string, unknown>;
    return this.validate(authoringSessionSchema, snapshot);
  }

  /** Rejects invalid producer responses and logs field paths without copying their contents. */
  private validate<T extends TSchema>(schema: T, value: unknown): Static<T> {
    if (!Value.Check(schema, value)) {
      const invalidPaths = [...Value.Errors(schema, value)].slice(0, 5).map((error) => error.path);
      this.logger.error({ message: "Authoring producer response failed validation", invalidPaths });
      throw new BadGatewayException("courseAuthoring.errors.invalidServiceResponse");
    }
    return value;
  }

  /** Normalizes producer transport and conflict errors into stable API exceptions. */
  private async call<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (isAxiosError<unknown>(error) && error.response?.status === 409) {
        const data = error.response.data;
        const detail = data && typeof data === "object" && "detail" in data ? data.detail : null;
        if (detail === "source_refresh_replacement_not_processed")
          throw new ConflictException("courseAuthoring.errors.sourceReplacementNotReady");
        if (
          typeof detail === "string" &&
          [
            "AUTHORING_SOURCE_SELECTION_REQUIRED",
            "source_refresh_old_source_not_selected",
            "source_refresh_replacement_already_selected",
            "source_refresh_override_sources_mismatch",
            "source_refresh_override_policy_mismatch",
            "source_refresh_override_section_not_selected",
          ].includes(detail)
        )
          throw new ConflictException("courseAuthoring.errors.sourceRefreshSelectionChanged");
        if (detail === "AUTHORING_STALE_PROPOSAL")
          throw new ConflictException("courseAuthoring.errors.revisionChanged");
        if (
          detail === "AUTHORING_PROPOSAL_ALREADY_ACCEPTED" ||
          detail === "AUTHORING_PROPOSAL_TERMINAL"
        )
          throw new ConflictException("courseAuthoring.errors.proposalNotReady");
        throw new ConflictException("courseAuthoring.errors.invalidCommand");
      }
      if (isAxiosError(error) && error.response?.status === 403)
        throw new ForbiddenException("common.toast.noAccess");
      if (isAxiosError(error) && error.response?.status === 404)
        throw new NotFoundException("courseAuthoring.errors.sessionNotFound");
      if (isAxiosError(error) && error.response?.status === 422)
        throw new BadRequestException("courseAuthoring.errors.invalidCommand");
      throw new BadGatewayException("adminCourseView.toast.lumaServiceUnavailable");
    }
  }
}
