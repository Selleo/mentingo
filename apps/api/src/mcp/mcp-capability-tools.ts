import { FEATURES, FEATURE_SETTINGS_KEYS, hasAnyPermission } from "@repo/shared";

import { bindToolActor } from "./mcp-native-read.types";
import {
  MCP_HELPDESK_GUIDANCE_KIND,
  MCP_HELPDESK_TOOL_NAMES,
} from "./mcp-self-onboarding.constants";
import {
  asMcpStudentUser,
  MCP_STUDENT_SEARCH_PERMISSIONS,
  hasMcpManagementSearchAccess,
} from "./mcp-student-access";
import { MCP_STUDENT_TOOL_PERMISSIONS, MCP_STUDENT_TOOL_FEATURES } from "./mcp-student-tools";
import { canListMcpTool } from "./mcp-tool-access";
import { MCP_SCOPES } from "./mcp-tool-scope";
import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";
import { MCP_UPLOAD_INSTRUCTIONS_SERVER } from "./mcp-upload-guidance";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpNativeFeatureCapabilities, McpReadFeatureCapability } from "./mcp.types";
import type { McpServer } from "@modelcontextprotocol/server";

export function registerMcpCapabilityTools(
  server: McpServer,
  { actor, actorAllowsTool, run, settingsService }: McpToolRegistrationContext,
): void {
  const binding = bindToolActor(actor);
  server.registerTool(
    "get_my_capabilities",
    {
      description:
        "Show current Mentingo capabilities. In native Assistant sessions, features distinguishes disabled modules from unavailable list/read access. Capability metadata does not establish factual content access.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getMyCapabilitiesInputSchema),
      annotations: { readOnlyHint: true },
    },
    async () =>
      run([], async (user) => {
        const settings = await settingsService.getGlobalSettings();
        const available = (name: string) => {
          if (!actorAllowsTool(actor, name)) return false;
          const management = canListMcpTool(name, user.permissions, settings);
          if (binding.scopes.includes(MCP_SCOPES.AUTHORING)) return management;
          const learner = asMcpStudentUser(user, settings);
          if (name === "global_search" && !hasMcpManagementSearchAccess(user.permissions))
            return hasAnyPermission(learner.permissions, MCP_STUDENT_SEARCH_PERMISSIONS);
          if (management) return true;
          const readerPermissions = Object.entries(MCP_STUDENT_TOOL_PERMISSIONS).find(
            ([tool]) => tool === name,
          )?.[1];
          const feature = Object.entries(MCP_STUDENT_TOOL_FEATURES).find(
            ([tool]) => tool === name,
          )?.[1];
          return Boolean(
            readerPermissions &&
              hasAnyPermission(learner.permissions, readerPermissions) &&
              (!feature || settings[FEATURE_SETTINGS_KEYS[feature]]),
          );
        };
        const readFeature = (
          enabled: boolean,
          listTool: string,
          readTool: string,
        ): McpReadFeatureCapability => ({
          enabled,
          canList: enabled && available(listTool),
          canRead: enabled && available(readTool),
        });
        const features: McpNativeFeatureCapabilities = {
          articles: readFeature(
            Boolean(settings[FEATURE_SETTINGS_KEYS[FEATURES.ARTICLES]]),
            "list_articles",
            "get_article",
          ),
          news: readFeature(
            Boolean(settings[FEATURE_SETTINGS_KEYS[FEATURES.NEWS]]),
            "list_news",
            "get_news",
          ),
          qa: readFeature(
            Boolean(settings[FEATURE_SETTINGS_KEYS[FEATURES.QA]]),
            "list_qa_entries",
            "get_qa_entry",
          ),
          developmentPaths: readFeature(
            Boolean(settings.learningPathsEnabled),
            "list_development_paths",
            "get_development_path",
          ),
        };
        const nativeReadAvailable = (feature: McpReadFeatureCapability) =>
          "native" in actor && (feature.canList || feature.canRead);
        return {
          course: {
            canCreate: available("create_course"),
            canManage: available("update_course"),
            canList: available("list_courses"),
            canManageGroupDeadlines: available("set_course_group_deadline"),
          },
          fileUploads: {
            genericUploadAvailable: available("request_generic_file_upload"),
            workflow: MCP_UPLOAD_INSTRUCTIONS_SERVER,
          },
          platformCustomization: available("update_platform_colors"),
          ownProfile: {
            canRead: available("get_my_user"),
            canUpdate: available("update_my_user"),
            canReadDetails: available("get_my_user_details"),
          },
          users: {
            canRead: available("list_users"),
            canUpdate: available("update_user"),
            canCreate: false,
            canDelete: false,
          },
          groups: {
            canRead: available("list_groups"),
            canCreate: available("create_group"),
            canUpdate: available("update_group"),
            canDelete: false,
          },
          globalSearch: available("global_search"),
          helpdesk: {
            canSearch: available(MCP_HELPDESK_TOOL_NAMES.SEARCH),
            canRead: available(MCP_HELPDESK_TOOL_NAMES.TUTORIAL),
            guidanceKind: MCP_HELPDESK_GUIDANCE_KIND,
          },
          categories: available("create_category") || available("list_categories"),
          articles:
            available("create_article") ||
            available("update_article") ||
            nativeReadAvailable(features.articles),
          news:
            available("create_news") ||
            available("update_news") ||
            nativeReadAvailable(features.news),
          qa:
            available("create_qa_entry") ||
            available("update_qa_entry") ||
            nativeReadAvailable(features.qa),
          developmentPaths:
            available("create_development_path") ||
            available("update_development_path") ||
            nativeReadAvailable(features.developmentPaths),
          ...("native" in actor ? { features } : {}),
        };
      }),
  );
}
