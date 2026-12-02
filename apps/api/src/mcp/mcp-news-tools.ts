import { ForbiddenException } from "@nestjs/common";
import { ENTITY_TYPES, FEATURES, NEWS_STATUS, PERMISSIONS } from "@repo/shared";

import { hasPermission } from "src/common/permissions/permission.utils";

import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export function registerMcpNewsTools(
  server: McpServer,
  {
    assertFeatureEnabled,
    getRevision,
    newsService,
    run,
    withExpectedRevision,
  }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "list_news",
    {
      description:
        "List manageable news posts by language and status (draft or published). Defaults to draft. Pages start at 1; the first page has up to 7 posts and later pages up to 9.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listNewsInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ language, status, page }) =>
      run([PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.NEWS);
        const result = await newsService.getManageableNewsList(
          language,
          page ?? 1,
          user,
          status ?? NEWS_STATUS.DRAFT,
        );
        return {
          news: result.data.map((item) => ({
            id: item.id,
            title: item.title,
            status: item.status,
            isPublic: item.isPublic,
          })),
          pagination: result.pagination,
        };
      }),
  );

  server.registerTool(
    "get_news",
    {
      description: "Read a manageable news post with editable content.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getNewsInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ id, language }) =>
      run([PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.NEWS);
        const news = await newsService.getNews(id, language, user);
        if (
          !hasPermission(user.permissions, PERMISSIONS.NEWS_MANAGE) &&
          news.authorId !== user.userId
        ) {
          throw new ForbiddenException("News post is not manageable");
        }
        return {
          id: news.id,
          title: news.title,
          summary: news.summary,
          content: news.plainContent,
          status: news.status,
          isPublic: news.isPublic,
          baseLanguage: news.baseLanguage,
          availableLocales: news.availableLocales,
          revision: await getRevision(ENTITY_TYPES.NEWS, id),
        };
      }),
  );

  server.registerTool(
    "create_news",
    {
      description: "Create a news draft in its base language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createNewsInputSchema),
    },
    async ({ language }) =>
      run([PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.NEWS);
        const news = await newsService.createNews({ language }, user);
        return { id: news.id, language, status: NEWS_STATUS.DRAFT };
      }),
  );

  server.registerTool(
    "update_news",
    {
      description:
        "Update a news post title, summary, or Tiptap rich content in one language, and optionally set public visibility. Upload local content files first with request_generic_file_upload(resource=news, targetId=id, language); follow its contentInsertion guidance, then read get_news for a fresh revision and save the complete content. Covers use request_editorial_cover_upload; videos use init_video_upload.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateNewsInputSchema),
    },
    async ({ id, language, title, summary, content, isPublic, expectedRevision }) =>
      run([PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.NEWS);
        if (
          title === undefined &&
          summary === undefined &&
          content === undefined &&
          isPublic === undefined
        )
          throw new ForbiddenException("No changes supplied");
        await withExpectedRevision(ENTITY_TYPES.NEWS, id, expectedRevision, () =>
          newsService.updateNews(
            id,
            {
              translations:
                title !== undefined || summary !== undefined || content !== undefined
                  ? [{ language, title, summary, content }]
                  : [],
              isPublic,
            },
            user,
          ),
        );
        return { id, language, revision: await getRevision(ENTITY_TYPES.NEWS, id) };
      }),
  );

  server.registerTool(
    "set_news_status",
    {
      description:
        "Publish or return an editable news post to draft. Publishing requires explicit confirmation.",
      inputSchema: asMcpInputSchema(McpToolSchemas.setNewsStatusInputSchema),
    },
    async ({ id, language, status, expectedRevision, confirmPublish }) =>
      run([PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.NEWS);
        const current = await newsService.getNews(id, language, user);
        if (
          !hasPermission(user.permissions, PERMISSIONS.NEWS_MANAGE) &&
          current.authorId !== user.userId
        )
          throw new ForbiddenException("News post is not manageable");
        if (status === NEWS_STATUS.PUBLISHED && confirmPublish !== true)
          throw new ForbiddenException("Publishing requires confirmation");
        await withExpectedRevision(ENTITY_TYPES.NEWS, id, expectedRevision, () =>
          newsService.updateNews(id, { translations: [], status }, user),
        );
        return { id, status, revision: await getRevision(ENTITY_TYPES.NEWS, id) };
      }),
  );

  server.registerTool(
    "add_news_language",
    {
      description: "Add a supported translation language to a news post.",
      inputSchema: asMcpInputSchema(McpToolSchemas.addNewsLanguageInputSchema),
    },
    async ({ id, language }) =>
      run([PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.NEWS);
        await newsService.createNewsLanguage(id, { language }, user);
        return { newsId: id, addedLanguage: language };
      }),
  );

  server.registerTool(
    "remove_news_language",
    {
      description: "Remove a non-base news translation after confirming its language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.removeNewsLanguageInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ id, language, confirmLanguage }) =>
      run([PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.NEWS);
        if (language !== confirmLanguage)
          throw new ForbiddenException("Language confirmation does not match");
        await newsService.deleteNewsLanguage(id, language, user);
        return { newsId: id, removedLanguage: language };
      }),
  );

  server.registerTool(
    "delete_news",
    {
      description: "Archive a news post after confirming its exact title.",
      inputSchema: asMcpInputSchema(McpToolSchemas.deleteNewsInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ id, language, confirmTitle }) =>
      run([PERMISSIONS.NEWS_MANAGE, PERMISSIONS.NEWS_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.NEWS);
        const current = await newsService.getNews(id, language, user);
        if (current.title !== confirmTitle)
          throw new ForbiddenException("Title confirmation does not match");
        await newsService.deleteNews(id, user);
        return { archivedId: id };
      }),
  );
}
