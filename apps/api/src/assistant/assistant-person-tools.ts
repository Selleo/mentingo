import { BadRequestException } from "@nestjs/common";
import { SUPPORTED_LANGUAGES } from "@repo/shared";

import type { CallToolResult } from "@modelcontextprotocol/server";
import type { NativeReadTool } from "src/mcp/mcp-native-read.types";

const selectedPersonTools = new Set(["get_user", "get_user_details", "list_user_groups"]);
const ownProfileTools = new Set(["get_my_user", "get_my_user_details"]);
export const isOwnProfileTool = (name: string) => ownProfileTools.has(name);
export const isSelectedPersonTool = (name: string) => selectedPersonTools.has(name);
const personRefPattern = "^@person_[1-9][0-9]*$";
const profiles = new Set(["user", "person", "profile", "mention"]);

export function scopedAssistantTool(tool: NativeReadTool): NativeReadTool[] {
  if (tool.name === "list_users") return [];
  if (tool.name === "global_search")
    return [
      {
        ...tool,
        description:
          "Search accessible learning content, categories and groups in an explicit language. Results have canonical tenant URLs.",
      },
    ];
  if (isOwnProfileTool(tool.name))
    return [
      { ...tool, description: "Read permitted role and account state for the current actor." },
    ];
  if (!isSelectedPersonTool(tool.name)) return [tool];
  return [
    {
      ...tool,
      description:
        "Read permitted non-identifying information for a person explicitly selected in this conversation. Use their exact scoped reference.",
      inputSchema: {
        type: "object",
        properties: { personRef: { type: "string", pattern: personRefPattern } },
        additionalProperties: false,
        required: ["personRef"],
      },
    },
  ];
}

export function selectedPersonArgument(args: Record<string, unknown>) {
  if (
    Object.keys(args).length !== 1 ||
    typeof args.personRef !== "string" ||
    !new RegExp(personRefPattern).test(args.personRef)
  )
    throw new BadRequestException("aiPerson.referenceUnavailable");
  return args.personRef;
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const scalarFields = new Set([
  ...Object.values(SUPPORTED_LANGUAGES),
  ..."id title name description summary text content body language baseLanguage defaultLanguage availableLanguages status slug archived isArchived enabled visible order position type kind label key value count total page perPage pageSize nextCursor hasMore url courseId chapterId lessonId groupId articleId pageKey tutorialKey guidanceKind entityType answer question questionTitle solutionExplanation matched matchedPassage matchedAttachmentFileName relevanceScore chapterTitle courseTitle courseChapterCount completedChapterCount searchMode semanticStatus publishedAt createdAt updatedAt isCorrect readable version".split(
    " ",
  ),
]);
const nestedFields = new Set(
  "data results items entries features access courses allCourses myCourses availableCourses lessons chapters paths learningPaths article articles news qa categories groups roleSlugs managedGroups roles resources pages tutorial tutorials sections steps questions answers options blocks paragraphs nodes children attrs marks content translations languages pagination links matches suggestions tags howTo prerequisites instructions highlights deadlines searchResults process scope".split(
    " ",
  ),
);
const personEntity = (row: Record<string, unknown>) =>
  ["firstName", "lastName", "email", "username", "userName", "login"].some((key) => key in row) ||
  [row.entityType, row.type, row.kind].some(
    (value) => typeof value === "string" && profiles.has(value),
  );

/** Project tool DTOs before workflow persistence, sources, model transport and trace capture. */
function contentValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(contentValue).filter((entry) => entry !== undefined);
  if (!object(value)) return value;
  if (personEntity(value)) return undefined;
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (!scalarFields.has(key) && !nestedFields.has(key)) continue;
    if (key === "url" && typeof child === "string" && /\/(?:profile|users)(?:\/|\?|$)/i.test(child))
      continue;
    const projected = contentValue(child);
    if (projected !== undefined) result[key] = projected;
  }
  return result;
}

export function projectAssistantResult(
  name: string,
  raw: CallToolResult,
  personRef?: string,
  canViewExtendedProfile = false,
): CallToolResult {
  if (raw.isError)
    return {
      isError: true,
      content: [{ type: "text", text: "The requested information is unavailable." }],
    };
  const source: Record<string, unknown> = object(raw.structuredContent)
    ? raw.structuredContent
    : {};
  let data: Record<string, unknown>;
  if (isSelectedPersonTool(name) || isOwnProfileTool(name)) {
    let row = source;
    if (object(source.data)) row = source.data;
    if (name === "list_user_groups" && Array.isArray(source.data)) row = { groups: source.data };
    data = { ...(personRef && { personRef }) };
    for (const key of [
      "roleSlugs",
      "groups",
      "managedGroups",
      "archived",
      "isArchived",
      ...(canViewExtendedProfile ? ["jobTitle"] : []),
    ]) {
      const field = row[key];
      if (!(key in row)) continue;
      if (key === "groups" || key === "managedGroups") {
        const groups = row[key];
        if (Array.isArray(groups))
          data[key] = groups.filter(object).map((group) => ({ id: group.id, name: group.name }));
      } else if (key === "roleSlugs" && Array.isArray(field))
        data[key] = field.filter((value: unknown) => typeof value === "string");
      else if (typeof row[key] === "string" || typeof row[key] === "boolean") data[key] = row[key];
    }
  } else if (name === "get_my_capabilities") {
    // Core independently validates this boolean capability manifest.
    const booleanTree = (value: unknown): unknown =>
      object(value)
        ? Object.fromEntries(
            Object.entries(value)
              .filter(([, child]) => object(child) || typeof child === "boolean")
              .map(([key, child]) => [key, booleanTree(child)]),
          )
        : value;
    data = { features: booleanTree(source.features) };
  } else {
    const projected = contentValue(source);
    data = object(projected) ? projected : {};
  }
  return { structuredContent: data, content: [{ type: "text", text: JSON.stringify(data) }] };
}
