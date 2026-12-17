import { ForbiddenException } from "@nestjs/common";
import { LEARNING_PATH_STATUSES, PERMISSIONS } from "@repo/shared";

import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export function registerMcpDevelopmentPathTools(
  server: McpServer,
  {
    assertLearningPathsEnabled,
    learningPathCourseService,
    learningPathService,
    run,
    withExpectedLearningPathRevision,
  }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "list_development_paths",
    {
      description:
        "List manageable development paths by language and optional title query, with IDs, titles and statuses. Pages start at 1 and contain up to 50 paths.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listDevelopmentPathsInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ language, page, query }) =>
      run(
        [PERMISSIONS.LEARNING_PATH_UPDATE, PERMISSIONS.LEARNING_PATH_UPDATE_OWN],
        async (user) => {
          await assertLearningPathsEnabled();
          const result = await learningPathService.getLearningPaths(
            user,
            page ?? 1,
            50,
            language,
            query,
          );
          const canUpdateAll = user.permissions.includes(PERMISSIONS.LEARNING_PATH_UPDATE);
          return {
            paths: result.data
              .filter((item) => canUpdateAll || item.authorId === user.userId)
              .map((item) => ({
                id: item.id,
                title: item.title,
                status: item.status,
                authorId: item.authorId,
                baseLanguage: item.baseLanguage,
              })),
            pagination: result.pagination,
          };
        },
      ),
  );

  server.registerTool(
    "get_development_path",
    {
      description: "Read authoring metadata and ordered course IDs for a development path.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getDevelopmentPathInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ pathId, language }) =>
      run(
        [PERMISSIONS.LEARNING_PATH_UPDATE, PERMISSIONS.LEARNING_PATH_UPDATE_OWN],
        async (user) => {
          await assertLearningPathsEnabled();
          const path = await learningPathService.getLearningPathById(pathId, user, language);
          if (
            !user.permissions.includes(PERMISSIONS.LEARNING_PATH_UPDATE) &&
            path.authorId !== user.userId
          )
            throw new ForbiddenException("Development path is not manageable");
          return {
            id: path.id,
            title: path.title,
            description: path.description,
            status: path.status,
            baseLanguage: path.baseLanguage,
            availableLocales: path.availableLocales,
            sequenceEnabled: path.sequenceEnabled,
            includesCertificate: path.includesCertificate,
            revision: path.updatedAt,
            courses: path.courses.map((course) => ({
              id: course.courseId,
              displayOrder: course.displayOrder,
            })),
          };
        },
      ),
  );

  server.registerTool(
    "create_development_path",
    {
      description:
        "Create a development path with title, description, optional status, sequence and certificate settings. It defaults to draft; publishing requires confirmPublish.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createDevelopmentPathInputSchema),
    },
    async ({ idempotencyKey: _idempotencyKey, confirmPublish, ...body }) =>
      run([PERMISSIONS.LEARNING_PATH_CREATE], async (user) => {
        await assertLearningPathsEnabled();
        if (body.status === LEARNING_PATH_STATUSES.PUBLISHED && confirmPublish !== true)
          throw new ForbiddenException("Publishing requires confirmation");
        const path = await learningPathService.createLearningPath(body, user);
        return { id: path.id, language: body.language, status: path.status };
      }),
  );

  server.registerTool(
    "update_development_path",
    {
      description:
        "Update localized development path text, sequence and certificate settings, including certificate font color or signature removal.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateDevelopmentPathInputSchema),
    },
    async ({
      pathId,
      language,
      expectedRevision,
      title,
      description,
      sequenceEnabled,
      includesCertificate,
      settings,
    }) =>
      run(
        [PERMISSIONS.LEARNING_PATH_UPDATE, PERMISSIONS.LEARNING_PATH_UPDATE_OWN],
        async (user) => {
          await assertLearningPathsEnabled();
          if (
            [title, description, sequenceEnabled, includesCertificate].every(
              (value) => value === undefined,
            ) &&
            (settings === undefined ||
              Object.values(settings).every((value) => value === undefined))
          )
            throw new ForbiddenException("No changes supplied");
          const path = await withExpectedLearningPathRevision(pathId, expectedRevision, () =>
            learningPathService.updateLearningPath(
              pathId,
              { language, title, description, sequenceEnabled, includesCertificate, settings },
              user,
            ),
          );
          return { id: path.id, language, revision: path.updatedAt };
        },
      ),
  );

  server.registerTool(
    "set_development_path_status",
    {
      description:
        "Change a development path's draft, private, or published status after checking its current revision.",
      inputSchema: asMcpInputSchema(McpToolSchemas.setDevelopmentPathStatusInputSchema),
    },
    async ({ pathId, language, status, expectedRevision, confirmPublish }) =>
      run(
        [PERMISSIONS.LEARNING_PATH_UPDATE, PERMISSIONS.LEARNING_PATH_UPDATE_OWN],
        async (user) => {
          await assertLearningPathsEnabled();
          await learningPathService.getLearningPathById(pathId, user, language);
          if (status === LEARNING_PATH_STATUSES.PUBLISHED && !confirmPublish)
            throw new ForbiddenException("Publication requires confirmation");
          const updated = await withExpectedLearningPathRevision(pathId, expectedRevision, () =>
            learningPathService.updateLearningPath(pathId, { status }, user),
          );
          return { id: pathId, status: updated.status, revision: updated.updatedAt };
        },
      ),
  );

  server.registerTool(
    "add_development_path_language",
    {
      description: "Add a supported translation language to a development path.",
      inputSchema: asMcpInputSchema(McpToolSchemas.addDevelopmentPathLanguageInputSchema),
    },
    async ({ pathId, language }) =>
      run(
        [PERMISSIONS.LEARNING_PATH_UPDATE, PERMISSIONS.LEARNING_PATH_UPDATE_OWN],
        async (user) => {
          await assertLearningPathsEnabled();
          await learningPathService.createLanguage(pathId, language, user);
          return { pathId, addedLanguage: language };
        },
      ),
  );

  server.registerTool(
    "list_development_path_courses",
    {
      description: "List course IDs in a development path in their exact display order.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listDevelopmentPathCoursesInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ pathId, language }) =>
      run(
        [PERMISSIONS.LEARNING_PATH_COURSE_UPDATE, PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN],
        async (user) => {
          await assertLearningPathsEnabled();
          const path = await learningPathService.getLearningPathById(pathId, user, language);
          if (
            !user.permissions.includes(PERMISSIONS.LEARNING_PATH_COURSE_UPDATE) &&
            path.authorId !== user.userId
          )
            throw new ForbiddenException("Development path is not manageable");
          return {
            pathId,
            courses: path.courses.map((course) => ({
              courseId: course.courseId,
              displayOrder: course.displayOrder,
            })),
          };
        },
      ),
  );

  server.registerTool(
    "add_courses_to_development_path",
    {
      description: "Add eligible course IDs to a development path.",
      inputSchema: asMcpInputSchema(McpToolSchemas.addCoursesToDevelopmentPathInputSchema),
    },
    async ({ pathId, courseIds }) =>
      run(
        [PERMISSIONS.LEARNING_PATH_COURSE_UPDATE, PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN],
        async (user) => {
          await assertLearningPathsEnabled();
          const added = await learningPathCourseService.addCoursesToLearningPath(
            pathId,
            { courseIds },
            user,
          );
          return { pathId, addedCourseIds: added.map((item) => item.courseId) };
        },
      ),
  );

  server.registerTool(
    "reorder_development_path_courses",
    {
      description: "Set the exact order of all courses in a development path.",
      inputSchema: asMcpInputSchema(McpToolSchemas.reorderDevelopmentPathCoursesInputSchema),
    },
    async ({ pathId, courseIds }) =>
      run(
        [PERMISSIONS.LEARNING_PATH_COURSE_UPDATE, PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN],
        async (user) => {
          await assertLearningPathsEnabled();
          return await learningPathCourseService.reorderLearningPathCourses(
            pathId,
            { courseIds },
            user,
          );
        },
      ),
  );

  server.registerTool(
    "remove_course_from_development_path",
    {
      description: "Remove a course from a development path after confirming its ID.",
      inputSchema: asMcpInputSchema(McpToolSchemas.removeCourseFromDevelopmentPathInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ pathId, courseId, confirmCourseId }) =>
      run(
        [PERMISSIONS.LEARNING_PATH_COURSE_UPDATE, PERMISSIONS.LEARNING_PATH_COURSE_UPDATE_OWN],
        async (user) => {
          await assertLearningPathsEnabled();
          if (courseId !== confirmCourseId)
            throw new ForbiddenException("Course confirmation does not match");
          await learningPathCourseService.removeCourseFromLearningPath(pathId, courseId, user);
          return { pathId, removedCourseId: courseId };
        },
      ),
  );

  server.registerTool(
    "delete_development_path",
    {
      description:
        "Permanently delete a development path after confirming its title and current revision.",
      inputSchema: asMcpInputSchema(McpToolSchemas.deleteDevelopmentPathInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ pathId, language, confirmTitle, expectedRevision }) =>
      run([PERMISSIONS.LEARNING_PATH_DELETE], async (user) => {
        await assertLearningPathsEnabled();
        const current = await learningPathService.getLearningPathById(pathId, user, language);
        if (current.title !== confirmTitle)
          throw new ForbiddenException("Development path confirmation or revision does not match");
        await withExpectedLearningPathRevision(pathId, expectedRevision, () =>
          learningPathService.deleteLearningPath(pathId, user),
        );
        return { deletedId: pathId };
      }),
  );
}
