import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";

import { toNodeHandler } from "@modelcontextprotocol/node";
import {
  createMcpHandler,
  McpServer,
  type RegisteredTool,
  type CallToolResult,
} from "@modelcontextprotocol/server";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import {
  ACTIVITY_LOG_ACTION_TYPES,
  ACTIVITY_LOG_RESOURCE_TYPES,
  ENTITY_TYPES,
  FEATURE_SETTINGS_KEYS,
  hasAnyPermission,
  type LessonTypes,
  type PermissionKey,
} from "@repo/shared";
import { eq } from "drizzle-orm";

import { ActivityLogsService } from "src/activity-logs/activity-logs.service";
import { ArticlesService } from "src/articles/services/articles.service";
import { CategoryService } from "src/category/category.service";
import { AdminChapterService } from "src/chapter/adminChapter.service";
import { AdminChapterRepository } from "src/chapter/repositories/adminChapter.repository";
import { DatabasePg } from "src/common";
import { CourseService } from "src/courses/course.service";
import { CourseTranslationService } from "src/courses/languages/course-translation.service";
import { FileService } from "src/file/file.service";
import { GlobalSearchService } from "src/global-search/global-search.service";
import { GroupService } from "src/group/group.service";
import { LearningPathCourseService } from "src/learning-path/services/learning-path-course.service";
import { LearningPathService } from "src/learning-path/services/learning-path.service";
import { AiJudgeConfigurationGenerationService } from "src/lesson/ai-judge-configuration/ai-judge-configuration-generation.service";
import { AiJudgeConfigurationService } from "src/lesson/ai-judge-configuration/ai-judge-configuration.service";
import { AiMentorConfigurationService } from "src/lesson/ai-mentor-configuration/services/ai-mentor-configuration.service";
import { AdminLessonService } from "src/lesson/services/adminLesson.service";
import { NewsService } from "src/news/news.service";
import { PermissionsService } from "src/permissions/permissions.service";
import { QAService } from "src/qa/services/qa.service";
import { QuizAuthoringService } from "src/quiz/services/quiz-authoring.service";
import { REDIS_CLIENT, RedisClient } from "src/redis";
import { ResourceLibraryService } from "src/resource-library/resource-library.service";
import { HelpdeskService } from "src/self-onboarding/self-onboarding.service";
import { SettingsService } from "src/settings/settings.service";
import { DB } from "src/storage/db/db.providers";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import {
  articles as articleRows,
  categories as categoryRows,
  chapters as chapterRows,
  courses as courseRows,
  learningPaths as learningPathRows,
  lessons as lessonRows,
  news as newsRows,
} from "src/storage/schema";
import { UserService } from "src/user/user.service";

import { McpActorRepository } from "./mcp-actor.repository";
import { registerMcpAdminTools } from "./mcp-admin-tools";
import { registerMcpAiJudgeTools } from "./mcp-ai-judge-tools";
import { registerMcpAiMentorTools } from "./mcp-ai-mentor-tools";
import { registerMcpArticleTools } from "./mcp-article-tools";
import { registerMcpAuthoringUploadTools } from "./mcp-authoring-upload-tools";
import { registerMcpCapabilityTools } from "./mcp-capability-tools";
import { registerMcpCategoryTools } from "./mcp-category-tools";
import { registerMcpChapterTools } from "./mcp-chapter-tools";
import { registerMcpCourseTools } from "./mcp-course-tools";
import { registerMcpCustomizationTools } from "./mcp-customization-tools";
import { registerMcpDevelopmentPathTools } from "./mcp-development-path-tools";
import { registerMcpLessonResourceTools } from "./mcp-lesson-resource-tools";
import { registerMcpLessonTools } from "./mcp-lesson-tools";
import { linkNativeReadResult } from "./mcp-native-links";
import {
  bindToolActor,
  NATIVE_READ_TOOL_NAMES,
  type BoundToolActor,
  type NativeReadActor,
  type NativeReadTool,
  type NativeReadRegistration,
} from "./mcp-native-read.types";
import { registerMcpNewsTools } from "./mcp-news-tools";
import { registerMcpQaTools } from "./mcp-qa-tools";
import { registerMcpScormTools } from "./mcp-scorm-tools";
import { MCP_CONTENT_SEARCH_PERMISSIONS, registerMcpSearchTools } from "./mcp-search-tools";
import { registerMcpHelpdeskTools } from "./mcp-self-onboarding-tools";
import { isMcpHelpdeskTool } from "./mcp-self-onboarding.constants";
import {
  asMcpStudentUser,
  MCP_STUDENT_SEARCH_PERMISSIONS,
  hasMcpManagementSearchAccess,
} from "./mcp-student-access";
import {
  registerMcpStudentLessonTools,
  MCP_STUDENT_LESSON_TOOL_PERMISSIONS,
} from "./mcp-student-lesson-tools";
import { McpStudentLessonRepository } from "./mcp-student-lesson.repository";
import {
  registerMcpStudentTools,
  MCP_STUDENT_TOOL_PERMISSIONS,
  MCP_STUDENT_TOOL_FEATURES,
} from "./mcp-student-tools";
import { canListMcpTool } from "./mcp-tool-access";
import { toMcpToolFailure } from "./mcp-tool-failure";
import { canUseMcpToolWithScopes, MCP_SCOPES } from "./mcp-tool-scope";
import { McpToolUsageRepository } from "./mcp-tool-usage.repository";
import { traceMcpTool } from "./mcp-tracing";
import { McpUploadGrantService } from "./mcp-upload-grant.service";
import { MCP_UPLOAD_INSTRUCTIONS_SERVER } from "./mcp-upload-guidance";
import { withMcpUploadInstructions } from "./mcp-upload-response";
import {
  MCP_READ_VIEWS,
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
  type McpReadView,
} from "./mcp.constants";

import type { McpGuardedFeature, McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type {
  McpCallContext,
  McpIdempotencyRecord,
  McpRevisionEntity,
  McpToolActor,
} from "./mcp.types";
import type { Request, Response } from "express";
import type { CurrentUserType } from "src/common/types/current-user.type";

@Injectable()
export class McpHttpService {
  private readonly logger = new Logger(McpHttpService.name);
  private readonly callContext = new AsyncLocalStorage<McpCallContext>();

  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    private readonly permissionsService: PermissionsService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly courseService: CourseService,
    private readonly courseTranslationService: CourseTranslationService,
    private readonly chapterService: AdminChapterService,
    private readonly chapterRepository: AdminChapterRepository,
    private readonly categoryService: CategoryService,
    private readonly lessonService: AdminLessonService,
    private readonly aiJudgeConfigurationService: AiJudgeConfigurationService,
    private readonly aiJudgeConfigurationGenerationService: AiJudgeConfigurationGenerationService,
    private readonly aiMentorConfigurationService: AiMentorConfigurationService,
    private readonly qaService: QAService,
    private readonly quizAuthoringService: QuizAuthoringService,
    private readonly articlesService: ArticlesService,
    private readonly newsService: NewsService,
    private readonly learningPathService: LearningPathService,
    private readonly learningPathCourseService: LearningPathCourseService,
    private readonly settingsService: SettingsService,
    private readonly uploadGrantService: McpUploadGrantService,
    private readonly fileService: FileService,
    private readonly resourceLibraryService: ResourceLibraryService,
    private readonly activityLogsService: ActivityLogsService,
    private readonly globalSearchService: GlobalSearchService,
    private readonly userService: UserService,
    private readonly groupService: GroupService,
    private readonly mcpStudentLessonRepository: McpStudentLessonRepository,
    private readonly mcpActorRepository: McpActorRepository,
    private readonly mcpToolUsageRepository: McpToolUsageRepository,
    private readonly helpdeskService: HelpdeskService,
  ) {}

  async handle(req: Request, res: Response, actor: McpToolActor): Promise<void> {
    await this.tenantDbRunnerService.runWithTenantContext(actor.grant.tenantId, async () => {
      const body = req.body as {
        method?: unknown;
        id?: unknown;
        params?: { name?: unknown; arguments?: unknown };
      };
      const args = body?.params?.arguments;
      const call: McpCallContext = {
        tool:
          body?.method === "tools/call" && typeof body?.params?.name === "string"
            ? body.params.name
            : "unknown",
        requestId:
          typeof body?.id === "string" || typeof body?.id === "number"
            ? String(body.id)
            : randomUUID(),
        arguments:
          args && typeof args === "object" && !Array.isArray(args)
            ? (args as Record<string, unknown>)
            : {},
      };
      if (body?.method === "tools/call") await this.recordToolCallUsage(actor.grant.userId);
      await this.callContext.run(call, async () => {
        const access = await this.permissionsService.getUserAccess(actor.grant.userId);
        const settings = await this.settingsService.getGlobalSettings();
        const handler = createMcpHandler(() =>
          this.createServer(actor, access.permissions, settings),
        );
        await toNodeHandler(handler)(req, res, req.body);
      });
    });
  }

  /** Usage counting must never block the tool call, so failures are only logged. */
  private async recordToolCallUsage(userId: string): Promise<void> {
    const usageDate = new Date().toISOString().slice(0, 10);
    try {
      await this.mcpToolUsageRepository.incrementDailyToolCalls(userId, usageDate);
    } catch (error) {
      this.logger.warn(`Failed to record MCP tool usage: ${String(error)}`);
    }
  }

  private createServer(
    actor: BoundToolActor,
    permissions: PermissionKey[],
    settings: Awaited<ReturnType<SettingsService["getGlobalSettings"]>>,
    nativeCollector?: McpServer,
  ): McpServer {
    const binding = bindToolActor(actor);
    const studentOnly = binding.scopes.includes(MCP_SCOPES.STUDENT_READ);
    const learnerSearch =
      studentOnly ||
      (!binding.scopes.includes(MCP_SCOPES.AUTHORING) &&
        !binding.scopes.includes(MCP_SCOPES.SEARCH) &&
        !hasMcpManagementSearchAccess(permissions));
    const learnerLessons = learnerSearch && this.actorAllowsTool(actor, "get_lesson");
    const discoveryUser = asMcpStudentUser(
      {
        userId: binding.userId,
        tenantId: binding.tenantId,
        email: binding.email,
        roleSlugs: [],
        permissions,
      },
      settings,
    );
    let instructions = MCP_UPLOAD_INSTRUCTIONS_SERVER;
    if (learnerLessons)
      instructions =
        "Search learner-visible courses, chapters, lessons, articles, news and Q&A. Use global_search with mode=hybrid to find relevant lessons and articles, then get_lesson/get_article to read their content. Use list_chapters/list_lessons to browse, or search_lessons for an unindexed literal text search. Free public courses and actively enrolled paid public or private courses only, including for administrators. This connection cannot modify content, update progress, access quiz answers, AI prompts, or file URLs.";
    else if (binding.scopes.includes(MCP_SCOPES.SEARCH))
      instructions =
        "Search learner-visible course metadata, articles, news and Q&A. No lesson content, modifications, administrative data or file URLs.";
    const server =
      nativeCollector ??
      new McpServer(
        { name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION },
        {
          instructions,
        },
      );
    // Collect reader adapters without registering a second tool under the same name.
    const learnerTools = new Map<string, { config: unknown; callback: unknown }>();
    const readerCollector = {
      registerTool: (name: string, config: unknown, callback: unknown) => {
        learnerTools.set(name, { config, callback });
      },
    } as unknown as McpServer;
    registerMcpStudentLessonTools(
      readerCollector,
      (permissions, operation) => this.run(actor, permissions, operation, MCP_READ_VIEWS.LEARNER),
      this.mcpStudentLessonRepository,
      binding.resource,
    );
    const readerPermissions = {
      ...MCP_STUDENT_TOOL_PERMISSIONS,
      ...MCP_STUDENT_LESSON_TOOL_PERMISSIONS,
    };
    registerMcpStudentTools(
      readerCollector,
      (permissions, operation) => this.run(actor, permissions, operation, MCP_READ_VIEWS.LEARNER),
      {
        courses: this.courseService,
        articles: this.articlesService,
        news: this.newsService,
        qa: this.qaService,
        assertFeatureEnabled: (feature) => this.assertFeatureEnabled(feature),
      },
      binding.resource,
    );
    const registerTool = server.registerTool.bind(server);
    server.registerTool = ((name: string, config: unknown, callback: unknown) => {
      const reader = learnerTools.get(name);
      const useReader =
        Boolean(reader) &&
        (studentOnly ||
          (!binding.scopes.includes(MCP_SCOPES.AUTHORING) &&
            !canListMcpTool(name, permissions, settings)));
      const selected = useReader ? reader : undefined;
      const tool = Reflect.apply(registerTool, server, [
        name,
        selected?.config ?? config,
        (input: unknown, extra: unknown) => {
          const execute = () =>
            Reflect.apply(
              (selected?.callback ?? callback) as (...args: unknown[]) => Promise<CallToolResult>,
              undefined,
              [input, extra],
            );
          if ("native" in actor) return execute();
          return traceMcpTool(name, actor, this.callContext.getStore(), input, execute);
        },
      ]) as RegisteredTool;
      const studentPermissions = Object.entries(readerPermissions).find(
        ([tool]) => tool === name,
      )?.[1];
      const studentFeature = Object.entries(MCP_STUDENT_TOOL_FEATURES).find(
        ([tool]) => tool === name,
      )?.[1];
      let permissionsAllow = canListMcpTool(name, permissions, settings);
      if (useReader) {
        permissionsAllow = Boolean(
          studentPermissions &&
            hasAnyPermission(discoveryUser.permissions, studentPermissions) &&
            (!studentFeature || settings[FEATURE_SETTINGS_KEYS[studentFeature]]),
        );
      } else if (isMcpHelpdeskTool(name)) {
        permissionsAllow = true;
      } else if (studentOnly || (name === "global_search" && learnerSearch)) {
        permissionsAllow =
          name === "global_search" &&
          hasAnyPermission(discoveryUser.permissions, MCP_STUDENT_SEARCH_PERMISSIONS);
      } else if (name === "global_search" && binding.scopes.includes(MCP_SCOPES.SEARCH)) {
        permissionsAllow = hasAnyPermission(permissions, MCP_CONTENT_SEARCH_PERMISSIONS);
      }
      if (!this.actorAllowsTool(actor, name) || !permissionsAllow) tool.disable();
      return tool;
    }) as typeof server.registerTool;

    if (
      !binding.scopes.includes(MCP_SCOPES.AUTHORING) &&
      !binding.scopes.includes(MCP_SCOPES.SEARCH) &&
      (studentOnly || !canListMcpTool("get_lesson", permissions, settings))
    ) {
      const search = learnerTools.get("search_lessons");
      if (!search) throw new Error("Learner lesson search adapter unavailable");
      Reflect.apply(server.registerTool, server, [
        "search_lessons",
        search.config,
        search.callback,
      ]);
    }

    const toolContext = this.createToolRegistrationContext(actor);
    registerMcpCapabilityTools(server, toolContext);
    registerMcpCourseTools(server, toolContext);
    registerMcpChapterTools(server, toolContext);
    registerMcpAuthoringUploadTools(server, toolContext);
    registerMcpScormTools(server, toolContext);
    registerMcpCategoryTools(server, toolContext);
    registerMcpLessonTools(server, toolContext);
    registerMcpAiMentorTools(server, toolContext);
    registerMcpAiJudgeTools(server, toolContext);
    registerMcpLessonResourceTools(server, toolContext);
    registerMcpQaTools(server, toolContext);
    registerMcpArticleTools(server, toolContext);
    registerMcpNewsTools(server, toolContext);
    registerMcpDevelopmentPathTools(server, toolContext);

    registerMcpAdminTools(
      server,
      { users: this.userService, groups: this.groupService, uploadGrants: this.uploadGrantService },
      toolContext.run,
    );
    registerMcpCustomizationTools(
      server,
      toolContext.run,
      this.settingsService,
      this.uploadGrantService,
    );
    registerMcpHelpdeskTools(server, toolContext.run, this.helpdeskService, binding.resource);
    registerMcpSearchTools(
      server,
      (permissions, operation) =>
        this.run(
          actor,
          permissions,
          operation,
          learnerSearch ? MCP_READ_VIEWS.LEARNER : MCP_READ_VIEWS.MANAGEMENT_SEARCH,
        ),
      this.globalSearchService,
      {
        resource: binding.resource,
        searchOnly: learnerSearch || binding.scopes.includes(MCP_SCOPES.SEARCH),
        studentOnly: learnerSearch,
        includeLearnerLessons: learnerLessons,
        excludePeople: "native" in actor,
      },
    );

    return server;
  }

  private createToolRegistrationContext(actor: BoundToolActor): McpToolRegistrationContext {
    return {
      actor,
      run: (permissions, operation) => this.run(actor, permissions, operation),
      db: this.db,
      articlesService: this.articlesService,
      aiJudgeConfigurationService: this.aiJudgeConfigurationService,
      aiJudgeConfigurationGenerationService: this.aiJudgeConfigurationGenerationService,
      aiMentorConfigurationService: this.aiMentorConfigurationService,
      categoryService: this.categoryService,
      chapterRepository: this.chapterRepository,
      chapterService: this.chapterService,
      courseService: this.courseService,
      courseTranslationService: this.courseTranslationService,
      fileService: this.fileService,
      learningPathService: this.learningPathService,
      learningPathCourseService: this.learningPathCourseService,
      lessonService: this.lessonService,
      newsService: this.newsService,
      qaService: this.qaService,
      quizAuthoringService: this.quizAuthoringService,
      resourceLibraryService: this.resourceLibraryService,
      settingsService: this.settingsService,
      uploadGrantService: this.uploadGrantService,
      actorAllowsTool: (toolActor, name) => this.actorAllowsTool(toolActor, name),
      assertFeatureEnabled: (feature) => this.assertFeatureEnabled(feature),
      assertLearningPathsEnabled: () => this.assertLearningPathsEnabled(),
      assertLessonInCourse: (...args) => this.assertLessonInCourse(...args),
      assertLessonType: (...args) => this.assertLessonType(...args),
      getRevision: (entity, id) => this.getRevision(entity, id),
      withExpectedRevision: (entity, id, expectedRevision, operation) =>
        this.withExpectedRevision(entity, id, expectedRevision, operation),
      withExpectedLearningPathRevision: (pathId, expectedRevision, operation) =>
        this.withExpectedLearningPathRevision(pathId, expectedRevision, operation),
    };
  }

  private actorAllowsTool(actor: BoundToolActor, name: string) {
    if ("native" in actor) return NATIVE_READ_TOOL_NAMES.has(name);
    if (actor.grant.expiresAt <= Date.now()) return false;
    return canUseMcpToolWithScopes(name, actor.grant.scopes);
  }

  async listNativeReadTools(
    userId: string,
    tenantId: string,
    origin: string,
  ): Promise<NativeReadTool[]> {
    const tools = await this.collectNativeReadTools(userId, tenantId, origin);
    return [...tools.values()]
      .filter((tool) => tool.enabled)
      .map(({ name, config }) => ({
        name,
        description: config.description ?? "",
        // TypeBox symbol metadata is not part of JSON Schema and cannot cross durable steps.
        inputSchema: JSON.parse(
          JSON.stringify(config.inputSchema["~standard"].jsonSchema.input()),
        ) as Record<string, unknown>,
      }));
  }

  async executeNativeReadTool(
    userId: string,
    tenantId: string,
    origin: string,
    name: string,
    args: Record<string, unknown>,
    onAuthorizedTool?: () => Promise<void>,
  ) {
    if (!NATIVE_READ_TOOL_NAMES.has(name)) throw new ForbiddenException("common.toast.noAccess");
    return this.tenantDbRunnerService.runWithTenant(tenantId, async () => {
      const tools = await this.collectNativeReadTools(userId, tenantId, origin, onAuthorizedTool);
      const tool = tools.get(name);
      if (!tool?.enabled) throw new ForbiddenException("assistant.errors.unavailable");
      const result = await tool.config.inputSchema["~standard"].validate(args);
      if (result.issues) throw new BadRequestException("assistant.errors.invalidToolInput");
      return this.callContext.run({ tool: name, arguments: args, requestId: randomUUID() }, () =>
        tool.callback(result.value),
      );
    });
  }

  private async collectNativeReadTools(
    userId: string,
    tenantId: string,
    origin: string,
    onAuthorizedTool?: () => Promise<void>,
  ) {
    return this.tenantDbRunnerService.runWithTenant(tenantId, async () => {
      const account = await this.mcpActorRepository.findActiveAccount(userId);
      if (!account) throw new ForbiddenException("common.toast.noAccess");
      const access = await this.permissionsService.getUserAccess(userId);
      const settings = await this.settingsService.getGlobalSettings();
      const actor: NativeReadActor = {
        native: { userId, tenantId, email: account.email, resource: origin },
        onAuthorizedTool,
      };
      const tools = new Map<string, NativeReadRegistration>();
      const collector = {
        registerTool: (
          name: string,
          config: NativeReadRegistration["config"],
          callback: (input: unknown) => Promise<CallToolResult>,
        ) => {
          const entry = { name, config, callback, enabled: NATIVE_READ_TOOL_NAMES.has(name) };
          if (entry.enabled) tools.set(name, entry);
          return {
            disable: () => {
              entry.enabled = false;
            },
          };
        },
      } as unknown as McpServer;
      this.createServer(actor, access.permissions, settings, collector);
      return tools;
    });
  }

  private async run<T extends Record<string, unknown>>(
    actor: BoundToolActor,
    requiredPermissions: PermissionKey[],
    operation: (user: CurrentUserType) => Promise<T>,
    view?: McpReadView,
  ) {
    const binding = bindToolActor(actor);
    const call = this.callContext.getStore();
    let auditUser: CurrentUserType = {
      userId: binding.userId,
      tenantId: binding.tenantId,
      sessionVersion: binding.sessionVersion,
      mfaVerified: binding.mfaVerified,
      email: binding.email,
      roleSlugs: [],
      permissions: [],
    };
    try {
      if (!this.actorAllowsTool(actor, call?.tool ?? "unknown")) {
        throw new ForbiddenException("MCP integration scope does not allow this tool");
      }
      const access = await this.permissionsService.getUserAccess(binding.userId);
      const account: CurrentUserType = {
        userId: binding.userId,
        tenantId: binding.tenantId,
        sessionVersion: binding.sessionVersion,
        mfaVerified: binding.mfaVerified,
        email: binding.email,
        roleSlugs: access.roleSlugs,
        permissions: access.permissions,
      };
      if (
        view === MCP_READ_VIEWS.MANAGEMENT_SEARCH &&
        !binding.scopes.includes(MCP_SCOPES.AUTHORING) &&
        !binding.scopes.includes(MCP_SCOPES.SEARCH) &&
        !hasMcpManagementSearchAccess(account.permissions)
      )
        throw new ForbiddenException("MCP search access changed; rediscover available tools");
      const user =
        view === MCP_READ_VIEWS.LEARNER || binding.scopes.includes(MCP_SCOPES.STUDENT_READ)
          ? asMcpStudentUser(account, await this.settingsService.getGlobalSettings())
          : account;
      if (
        requiredPermissions.length > 0 &&
        !hasAnyPermission(user.permissions, requiredPermissions)
      ) {
        throw new ForbiddenException("Missing MCP content permission");
      }
      auditUser = user;
      if ("native" in actor) await actor.onAuthorizedTool?.();
      const result = await this.executeIdempotent(actor, call, () => operation(user));
      await this.auditCall(auditUser, actor, call, "success", result);
      const linkedResult =
        "native" in actor && call
          ? linkNativeReadResult(call.tool, result, {
              origin: binding.resource,
              arguments: call.arguments,
              user,
              learner: view === MCP_READ_VIEWS.LEARNER,
            })
          : result;
      const uploadResult = withMcpUploadInstructions(
        linkedResult,
        binding.resource,
        call?.arguments ?? {},
      );
      const response = call ? { ...uploadResult, requestId: call.requestId } : uploadResult;
      return {
        content: [{ type: "text" as const, text: JSON.stringify(response) }],
        structuredContent: response,
      };
    } catch (error) {
      await this.auditCall(auditUser, actor, call, "failure");
      const failure = toMcpToolFailure(error, call?.requestId);
      return {
        content: [{ type: "text" as const, text: JSON.stringify(failure) }],
        isError: true,
      };
    }
  }

  private async executeIdempotent<T extends Record<string, unknown>>(
    actor: BoundToolActor,
    call: McpCallContext | undefined,
    operation: () => Promise<T>,
  ): Promise<T> {
    if ("native" in actor) return operation();
    const idempotencyKey = call?.arguments.idempotencyKey;
    if (typeof idempotencyKey !== "string" || !call) return operation();

    const scope = [
      actor.grant.tenantId,
      actor.grant.userId,
      actor.grant.clientId,
      call.tool,
      idempotencyKey,
    ].join(":");
    const key = `mcp:idempotency:${createHash("sha256").update(scope).digest("hex")}`;
    const fingerprint = createHash("sha256")
      .update(
        JSON.stringify(
          Object.entries(call.arguments).sort(([left], [right]) => left.localeCompare(right)),
        ),
      )
      .digest("hex");
    const pending: McpIdempotencyRecord = { fingerprint, state: "pending" };
    const claimed = await this.redis.set(key, JSON.stringify(pending), { NX: true, EX: 86400 });
    if (!claimed) {
      const stored = await this.redis.get(key);
      if (!stored) throw new ConflictException("Retry state changed; retry the request");
      const record = JSON.parse(stored) as McpIdempotencyRecord;
      if (record.fingerprint !== fingerprint)
        throw new ConflictException("Idempotency key was used with different input");
      if (record.state !== "complete" || !record.result)
        throw new ConflictException("A request with this idempotency key is still in progress");
      return record.result as T;
    }

    let completed = false;
    try {
      const result = await operation();
      completed = true;
      try {
        await this.redis.set(
          key,
          JSON.stringify({ fingerprint, state: "complete", result } satisfies McpIdempotencyRecord),
          { EX: 86400 },
        );
      } catch (error) {
        this.logger.error(
          `Failed to cache MCP idempotency result for ${call.tool}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
      return result;
    } catch (error) {
      if (!completed && error instanceof HttpException && error.getStatus() < 500)
        await this.redis.del(key);
      throw error;
    }
  }

  private async auditCall(
    user: CurrentUserType,
    actor: BoundToolActor,
    call: McpCallContext | undefined,
    outcome: "success" | "failure",
    result?: Record<string, unknown>,
  ): Promise<void> {
    if ("native" in actor || !call || call.tool === "unknown") return;
    const entityId = [
      "lessonId",
      "chapterId",
      "courseId",
      "newsId",
      "qaId",
      "pathId",
      "userId",
      "groupId",
      "id",
      "targetId",
    ]
      .map((key) => call.arguments[key])
      .find((value): value is string => typeof value === "string");
    try {
      await this.activityLogsService.recordActivity({
        actor: user,
        operation: ACTIVITY_LOG_ACTION_TYPES.UPDATE,
        resourceType: ACTIVITY_LOG_RESOURCE_TYPES.INTEGRATION,
        context: {
          clientId: actor.grant.clientId,
          tool: call.tool,
          requestId: call.requestId,
          outcome,
          ...(entityId ? { entityId } : {}),
          ...(typeof result?.id === "string" ? { resultId: result.id } : {}),
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to audit MCP tool ${call.tool}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private async assertLessonInCourse(
    courseId: string,
    chapterId: string,
    lessonId: string,
    language: Parameters<CourseService["getBetaCourseById"]>[1],
    user: CurrentUserType,
  ): Promise<void> {
    const course = await this.courseService.getBetaCourseById(courseId, language, user);
    if (
      !course.chapters
        .find((chapter) => chapter.id === chapterId)
        ?.lessons?.some((lesson) => lesson.id === lessonId)
    )
      throw new NotFoundException("Lesson is outside this chapter");
  }

  private async assertLessonType(
    courseId: string,
    chapterId: string,
    lessonId: string,
    language: Parameters<CourseService["getBetaCourseById"]>[1],
    expectedType: LessonTypes,
    user: CurrentUserType,
  ) {
    const course = await this.courseService.getBetaCourseById(courseId, language, user);
    const lesson = course.chapters
      .find((chapter) => chapter.id === chapterId)
      ?.lessons?.find((item) => item.id === lessonId);
    if (!lesson || lesson.type !== expectedType)
      throw new NotFoundException("Lesson type or parent does not match");
    return lesson;
  }

  private async getRevision(entity: McpRevisionEntity, id: string): Promise<string> {
    const table = this.revisionTable(entity);
    const [row] = await this.db.select().from(table).where(eq(table.id, id));
    if (!row) throw new NotFoundException("Authoring entity not found");
    return createHash("sha256").update(JSON.stringify(row)).digest("hex");
  }

  private async withExpectedRevision<T>(
    entity: McpRevisionEntity,
    id: string,
    expectedRevision: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    return this.tenantDbRunnerService.transactionWithHandle(async (trx) => {
      const table = this.revisionTable(entity);
      const [row] = await trx.select().from(table).where(eq(table.id, id)).for("update");
      if (!row) throw new NotFoundException("Authoring entity not found");
      const currentRevision = createHash("sha256").update(JSON.stringify(row)).digest("hex");
      if (currentRevision !== expectedRevision)
        throw new ConflictException("Authoring entity changed; read it again before editing");
      return operation();
    });
  }

  private revisionTable(entity: McpRevisionEntity) {
    switch (entity) {
      case ENTITY_TYPES.CATEGORY:
        return categoryRows;
      case ENTITY_TYPES.COURSE:
        return courseRows;
      case ENTITY_TYPES.CHAPTER:
        return chapterRows;
      case ENTITY_TYPES.LESSON:
        return lessonRows;
      case ENTITY_TYPES.NEWS:
        return newsRows;
      case ENTITY_TYPES.ARTICLES:
        return articleRows;
    }
  }

  private async withExpectedLearningPathRevision<T>(
    pathId: string,
    expectedRevision: string,
    operation: () => Promise<T>,
  ): Promise<T> {
    return this.tenantDbRunnerService.transactionWithHandle(async (trx) => {
      const [row] = await trx
        .select({ updatedAt: learningPathRows.updatedAt })
        .from(learningPathRows)
        .where(eq(learningPathRows.id, pathId))
        .for("update");
      if (!row) throw new NotFoundException("Authoring entity not found");
      if (row.updatedAt !== expectedRevision)
        throw new ForbiddenException("Development path changed; read it again");
      return operation();
    });
  }

  private async assertFeatureEnabled(feature: McpGuardedFeature): Promise<void> {
    const settings = await this.settingsService.getGlobalSettings();
    if (!settings[FEATURE_SETTINGS_KEYS[feature]])
      throw new ForbiddenException("Feature is unavailable");
  }

  private async assertLearningPathsEnabled(): Promise<void> {
    const settings = await this.settingsService.getGlobalSettings();
    if (!settings.learningPathsEnabled)
      throw new ForbiddenException("Development paths are unavailable");
  }
}
