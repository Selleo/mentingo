import { ForbiddenException } from "@nestjs/common";
import { ARTICLE_STATUS, ENTITY_TYPES, FEATURES, PERMISSIONS } from "@repo/shared";

import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export function registerMcpArticleTools(
  server: McpServer,
  {
    articlesService,
    assertFeatureEnabled,
    getRevision,
    run,
    withExpectedRevision,
  }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "list_article_sections",
    {
      description: "List article sections and their article IDs for the selected language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listArticleSectionsInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ language }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        return await articlesService.getArticlesToc(language, true, user);
      }),
  );

  server.registerTool(
    "get_article_section",
    {
      description: "Read one article section title and language information.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getArticleSectionInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ id, language }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        const section = await articlesService.getArticleSection(id, language, user);
        return {
          id: section.id,
          title: section.title,
          baseLanguage: section.baseLanguage,
          availableLocales: section.availableLocales,
        };
      }),
  );

  server.registerTool(
    "create_article_section",
    {
      description: "Create an article section in the selected base language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createArticleSectionInputSchema),
    },
    async ({ language }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        const section = await articlesService.createArticleSection({ language }, user);
        return { id: section.id, language };
      }),
  );

  server.registerTool(
    "update_article_section",
    {
      description: "Update an article section title in an available language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateArticleSectionInputSchema),
    },
    async ({ id, language, title }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        await articlesService.updateArticleSection(
          id,
          { translations: [{ language, title }] },
          user,
        );
        return { id, language, title };
      }),
  );

  server.registerTool(
    "add_article_section_language",
    {
      description: "Add a supported translation language to an article section.",
      inputSchema: asMcpInputSchema(McpToolSchemas.addArticleSectionLanguageInputSchema),
    },
    async ({ id, language }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        await articlesService.createArticleSectionLanguage(id, { language }, user);
        return { sectionId: id, addedLanguage: language };
      }),
  );

  server.registerTool(
    "remove_article_section_language",
    {
      description: "Remove a non-base article section translation after confirming its language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.removeArticleSectionLanguageInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ id, language, confirmLanguage }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        if (language !== confirmLanguage)
          throw new ForbiddenException("Language confirmation does not match");
        await articlesService.deleteArticleSectionLanguage(id, language, user);
        return { sectionId: id, removedLanguage: language };
      }),
  );

  server.registerTool(
    "delete_article_section",
    {
      description: "Delete an empty article section after confirming its exact title.",
      inputSchema: asMcpInputSchema(McpToolSchemas.deleteArticleSectionInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ id, language, confirmTitle }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        const section = await articlesService.getArticleSection(id, language, user);
        if (section.title !== confirmTitle)
          throw new ForbiddenException("Title confirmation does not match");
        await articlesService.deleteArticleSection(id, user);
        return { deletedId: id };
      }),
  );

  server.registerTool(
    "get_article",
    {
      description: "Read an article draft or published article for editing.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getArticleInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ id, language }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        const article = await articlesService.getArticle(id, language, true, user);
        return {
          id: article.id,
          title: article.title,
          summary: article.summary,
          content: article.plainContent,
          baseLanguage: article.baseLanguage,
          availableLocales: article.availableLocales,
          sectionId: article.articleSectionId,
          isPublic: article.isPublic,
          revision: await getRevision(ENTITY_TYPES.ARTICLES, article.id),
        };
      }),
  );

  server.registerTool(
    "list_articles",
    {
      description:
        "List manageable published articles and drafts by language, optional status and title query. Pages start at 1 and contain up to 50 articles.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listArticlesInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ language, status, query, page }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        const [visible, drafts] = await Promise.all([
          articlesService.getArticles(language, user),
          articlesService.getDraftArticles(language, user),
        ]);
        const manageable = new Map([...visible, ...drafts].map((article) => [article.id, article]));
        const search = query?.toLocaleLowerCase();
        const filtered = [...manageable.values()].filter(
          (article) =>
            (user.permissions.includes(PERMISSIONS.ARTICLE_MANAGE) ||
              article.authorId === user.userId) &&
            (!status || article.status === status) &&
            (!search || article.title.toLocaleLowerCase().includes(search)),
        );
        const currentPage = page ?? 1;
        return {
          articles: filtered.slice((currentPage - 1) * 50, currentPage * 50).map((article) => ({
            id: article.id,
            title: article.title,
            status: article.status,
            sectionId: article.articleSectionId,
            isPublic: article.isPublic,
          })),
          total: filtered.length,
          page: currentPage,
        };
      }),
  );

  server.registerTool(
    "create_article",
    {
      description:
        "Create a published article in an existing section, matching the Mentingo article API. It starts with the default title and empty content; use update_article immediately to set its title, summary, and content.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createArticleInputSchema),
    },
    async ({ language, sectionId }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        const article = await articlesService.createArticle({ language, sectionId }, user);
        return { id: article.id, sectionId, language, status: ARTICLE_STATUS.PUBLISHED };
      }),
  );

  server.registerTool(
    "update_article",
    {
      description:
        "Update an article title, summary, or Tiptap rich content in one language, and optionally set public visibility. Upload local content files first with request_generic_file_upload(resource=articles, targetId=id, language); follow its contentInsertion guidance, then read get_article for a fresh revision and save the complete content. Covers use request_editorial_cover_upload; videos use init_video_upload.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateArticleInputSchema),
    },
    async ({ id, language, expectedRevision, title, summary, content, isPublic }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        if (
          title === undefined &&
          summary === undefined &&
          content === undefined &&
          isPublic === undefined
        )
          throw new ForbiddenException("No changes supplied");
        await withExpectedRevision(ENTITY_TYPES.ARTICLES, id, expectedRevision, () =>
          articlesService.updateArticle(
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
        return {
          id,
          language,
          isPublic,
          revision: await getRevision(ENTITY_TYPES.ARTICLES, id),
        };
      }),
  );

  server.registerTool(
    "add_article_language",
    {
      description: "Add a supported translation language to an article.",
      inputSchema: asMcpInputSchema(McpToolSchemas.addArticleLanguageInputSchema),
    },
    async ({ id, language }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        await articlesService.createArticleLanguage(id, { language }, user);
        return { articleId: id, addedLanguage: language };
      }),
  );

  server.registerTool(
    "remove_article_language",
    {
      description: "Remove a non-base article translation after confirming its language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.removeArticleLanguageInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ id, language, confirmLanguage }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        if (language !== confirmLanguage)
          throw new ForbiddenException("Language confirmation does not match");
        await articlesService.deleteArticleLanguage(id, language, user);
        return { articleId: id, removedLanguage: language };
      }),
  );

  server.registerTool(
    "delete_article",
    {
      description: "Archive an article after confirming its exact title.",
      inputSchema: asMcpInputSchema(McpToolSchemas.deleteArticleInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ id, language, confirmTitle }) =>
      run([PERMISSIONS.ARTICLE_MANAGE, PERMISSIONS.ARTICLE_MANAGE_OWN], async (user) => {
        await assertFeatureEnabled(FEATURES.ARTICLES);
        const article = await articlesService.getArticle(id, language, true, user);
        if (article.title !== confirmTitle)
          throw new ForbiddenException("Title confirmation does not match");
        await articlesService.deleteArticle(id, user);
        return { archivedId: id };
      }),
  );
}
