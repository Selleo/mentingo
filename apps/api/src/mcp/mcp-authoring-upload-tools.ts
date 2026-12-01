import { NotFoundException } from "@nestjs/common";
import { ENTITY_TYPES, PERMISSIONS, type PermissionKey } from "@repo/shared";

import { registerMcpGenericUploadTool } from "./mcp-generic-upload-tools";
import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";
import { MCP_QUIZ_QUESTION_IMAGE_FOLLOW_UP } from "./mcp-upload-guidance";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpUploadTargetType } from "./mcp.types";
import type { McpServer } from "@modelcontextprotocol/server";

function uploadPermissions(targetType: McpUploadTargetType): PermissionKey[] {
  if (targetType === ENTITY_TYPES.COURSE || targetType === ENTITY_TYPES.LESSON)
    return [PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN];
  if (targetType === ENTITY_TYPES.ARTICLES)
    return [PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN];
  return [PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN];
}

export function registerMcpAuthoringUploadTools(
  server: McpServer,
  { fileService, run, uploadGrantService }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "request_authoring_upload",
    {
      description:
        "Get a short-lived grant for one local lesson, article, or news file. The response supplies the exact uploadUrl, method, Bearer header, multipart fields and fileField. For a lesson, send bytes there, take data.resourceId from the upload HTTP response, then call insert_lesson_resource with that ID and the same lessonId; the upload alone does not place the file in lesson content.",
      inputSchema: asMcpInputSchema(McpToolSchemas.requestAuthoringUploadInputSchema),
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async ({ targetType, targetId, language, filename, mimeType, size }) =>
      run(uploadPermissions(targetType), (user) => {
        if (targetType === ENTITY_TYPES.LESSON) {
          return uploadGrantService.issueLessonGrant(user, {
            lessonId: targetId,
            language,
            filename,
            mimeType,
            size,
          });
        }
        return uploadGrantService.issueEditorialGrant(user, {
          targetType,
          targetId,
          language,
          filename,
          mimeType,
          size,
        });
      }),
  );

  registerMcpGenericUploadTool(server, run, uploadGrantService);

  server.registerTool(
    "request_course_upload",
    {
      description:
        "Get a one-use course thumbnail or certificate-signature upload grant. Use the exact uploadRequest.url, PATCH method, Bearer header, fileField and fields returned; never substitute another host.",
      inputSchema: asMcpInputSchema(McpToolSchemas.requestCourseUploadInputSchema),
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async ({ courseId, language, kind, filename, mimeType, size, thumbnailPositionY }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], (user) =>
        uploadGrantService.issueCourseGrant(user, {
          targetId: courseId,
          language,
          kind,
          filename,
          mimeType,
          size,
          thumbnailPositionY,
        }),
      ),
  );

  server.registerTool(
    "request_development_path_upload",
    {
      description:
        "Get a one-use development path thumbnail or certificate-signature grant with the exact upload URL and multipart request details.",
      inputSchema: asMcpInputSchema(McpToolSchemas.requestDevelopmentPathUploadInputSchema),
    },
    async ({ pathId, kind, filename, mimeType, size }) =>
      run([PERMISSIONS.LEARNING_PATH_UPDATE, PERMISSIONS.LEARNING_PATH_UPDATE_OWN], (user) =>
        uploadGrantService.issueLearningPathGrant(user, {
          targetId: pathId,
          kind,
          filename,
          mimeType,
          size,
        }),
      ),
  );

  server.registerTool(
    "request_editorial_cover_upload",
    {
      description:
        "Get a one-use localized article or news cover grant with the exact upload URL, Bearer header and multipart request details.",
      inputSchema: asMcpInputSchema(McpToolSchemas.requestEditorialCoverUploadInputSchema),
    },
    async ({ targetType, targetId, language, filename, mimeType, size, translations }) =>
      run(uploadPermissions(targetType), (user) =>
        uploadGrantService.issueEditorialCoverGrant(user, {
          targetType,
          targetId,
          language,
          filename,
          mimeType,
          size,
          translations,
        }),
      ),
  );

  server.registerTool(
    "request_ai_mentor_avatar_upload",
    {
      description:
        "Get a one-use AI Mentor avatar grant with the exact upload URL, Bearer header and multipart request details.",
      inputSchema: asMcpInputSchema(McpToolSchemas.requestAiMentorAvatarUploadInputSchema),
    },
    async ({ lessonId, filename, mimeType, size }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], (user) =>
        uploadGrantService.issueAvatarGrant(user, {
          targetId: lessonId,
          filename,
          mimeType,
          size,
        }),
      ),
  );

  server.registerTool(
    "request_quiz_question_image_upload",
    {
      description:
        "Get a one-use grant to upload one quiz question image for a course you can edit. Send the image to the returned uploadRequest, take data.resourceId from the upload HTTP response and pass it as that question's photoResourceId in create_quiz_lesson or update_quiz_lesson. Works before the quiz lesson exists.",
      inputSchema: asMcpInputSchema(McpToolSchemas.requestQuizQuestionImageUploadInputSchema),
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async ({ courseId, language, filename, mimeType, size }) =>
      run([PERMISSIONS.COURSE_UPDATE, PERMISSIONS.COURSE_UPDATE_OWN], async (user) => ({
        ...(await uploadGrantService.issueQuizQuestionImageGrant(user, {
          targetId: courseId,
          language,
          filename,
          mimeType,
          size,
        })),
        contentInsertion: MCP_QUIZ_QUESTION_IMAGE_FOLLOW_UP,
      })),
  );

  server.registerTool(
    "init_video_upload",
    {
      description:
        "Initialize a resumable video upload for a course trailer or authoring attachment. Upload directly to the returned uploadUrl using TUS and tusHeaders; this is not a multipart form upload.",
      inputSchema: asMcpInputSchema(McpToolSchemas.initVideoUploadInputSchema),
    },
    async ({ targetType, targetId, language, filename, mimeType, size }) =>
      run(uploadPermissions(targetType), (user) =>
        uploadGrantService.issueVideoTusGrant(user, {
          targetType,
          targetId,
          language,
          filename,
          mimeType,
          size,
        }),
      ),
  );

  server.registerTool(
    "get_video_upload_status",
    {
      description: "Read the processing status of a video upload initialized by your account.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getVideoUploadStatusInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ uploadId }) =>
      run([], async (user) => {
        const state = await fileService.getVideoUploadStatus(uploadId);
        if (!state || state.userId !== user.userId || state.tenantId !== user.tenantId)
          throw new NotFoundException("Video upload not found");
        return {
          uploadId,
          status: state.status,
          resourceId: state.resourceId,
          error: state.error,
        };
      }),
  );
}
