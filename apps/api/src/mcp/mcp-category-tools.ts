import { ForbiddenException } from "@nestjs/common";
import { ENTITY_TYPES, PERMISSIONS } from "@repo/shared";

import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export function registerMcpCategoryTools(
  server: McpServer,
  { categoryService, getRevision, run, withExpectedRevision }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "list_course_categories",
    {
      description:
        "List valid course category IDs and names, optionally filtered by title. Pages start at 1 and contain up to 50 categories.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listCourseCategoriesInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ language, query, page }) =>
      run([PERMISSIONS.COURSE_CREATE], async (user) => {
        const result = await categoryService.getCategories(
          { filters: { title: query }, language, page: page ?? 1, perPage: 50 },
          user.permissions,
        );
        return {
          categories: result.data.map((category) => ({ id: category.id, title: category.title })),
          pagination: result.pagination,
        };
      }),
  );

  server.registerTool(
    "list_categories",
    {
      description:
        "List categories you can manage in a selected language. Filter by title and sort by title or creation date. Pages start at 1; pageSize accepts 1–50 and defaults to 20.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listCategoriesInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ language, query, page, pageSize, sort }) =>
      run([PERMISSIONS.CATEGORY_MANAGE], async (user) => {
        const result = await categoryService.getCategories(
          { filters: { title: query }, language, page: page ?? 1, perPage: pageSize ?? 20, sort },
          user.permissions,
        );
        return {
          categories: result.data.map((category) => ({
            id: category.id,
            title: category.title,
            baseLanguage: category.baseLanguage,
            availableLocales: category.availableLocales,
          })),
          pagination: result.pagination,
        };
      }),
  );

  server.registerTool(
    "get_category",
    {
      description:
        "Read one category's localized title, base language, available translations, and current revision before editing it.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getCategoryInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ categoryId, language }) =>
      run([PERMISSIONS.CATEGORY_MANAGE], async () => {
        const category = await categoryService.getCategoryById(categoryId, language);
        return {
          id: category.id,
          title: category.title,
          baseLanguage: category.baseLanguage,
          availableLocales: category.availableLocales,
          language,
          revision: await getRevision(ENTITY_TYPES.CATEGORY, categoryId),
        };
      }),
  );

  server.registerTool(
    "create_category",
    {
      description:
        "Create a course category with a title in its base language. Reuse idempotencyKey only when retrying this exact creation.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createCategoryInputSchema),
      annotations: { readOnlyHint: false, idempotentHint: false },
    },
    async ({ idempotencyKey: _idempotencyKey, ...body }) =>
      run([PERMISSIONS.CATEGORY_MANAGE], async (user) => {
        const category = await categoryService.createCategory(body, user);
        return {
          id: category.id,
          title: category.title,
          baseLanguage: category.baseLanguage,
          revision: await getRevision(ENTITY_TYPES.CATEGORY, category.id),
        };
      }),
  );

  server.registerTool(
    "update_category",
    {
      description:
        "Change a category title in an existing translation. Read get_category first and pass its current expectedRevision.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateCategoryInputSchema),
      annotations: { readOnlyHint: false },
    },
    async ({ categoryId, language, title, expectedRevision }) =>
      run([PERMISSIONS.CATEGORY_MANAGE], async (user) => {
        const category = await withExpectedRevision(
          ENTITY_TYPES.CATEGORY,
          categoryId,
          expectedRevision,
          () => categoryService.updateCategory(categoryId, { language, title }, user),
        );
        return {
          id: category.id,
          title: category.title,
          language,
          revision: await getRevision(ENTITY_TYPES.CATEGORY, categoryId),
        };
      }),
  );

  server.registerTool(
    "add_category_language",
    {
      description:
        "Add a supported translation language to a category; then use update_category to set its title.",
      inputSchema: asMcpInputSchema(McpToolSchemas.addCategoryLanguageInputSchema),
      annotations: { readOnlyHint: false },
    },
    async ({ categoryId, language, expectedRevision }) =>
      run([PERMISSIONS.CATEGORY_MANAGE], async (user) => {
        const category = await withExpectedRevision(
          ENTITY_TYPES.CATEGORY,
          categoryId,
          expectedRevision,
          () => categoryService.createLanguage(categoryId, language, user),
        );
        return {
          id: category.id,
          language,
          availableLocales: category.availableLocales,
          revision: await getRevision(ENTITY_TYPES.CATEGORY, categoryId),
        };
      }),
  );

  server.registerTool(
    "remove_category_language",
    {
      description:
        "Remove a category translation after confirming its exact language. The base language cannot be removed.",
      inputSchema: asMcpInputSchema(McpToolSchemas.removeCategoryLanguageInputSchema),
      annotations: { destructiveHint: true },
    },
    async ({ categoryId, language, confirmLanguage, expectedRevision }) =>
      run([PERMISSIONS.CATEGORY_MANAGE], async (user) => {
        if (language !== confirmLanguage)
          throw new ForbiddenException("Category language confirmation does not match");
        const category = await withExpectedRevision(
          ENTITY_TYPES.CATEGORY,
          categoryId,
          expectedRevision,
          () => categoryService.deleteLanguage(categoryId, language, user),
        );
        return {
          id: category.id,
          removedLanguage: language,
          availableLocales: category.availableLocales,
          revision: await getRevision(ENTITY_TYPES.CATEGORY, categoryId),
        };
      }),
  );

  server.registerTool(
    "set_category_base_language",
    {
      description:
        "Make an existing category translation the base language. It must already have a title and no other category may use that base title.",
      inputSchema: asMcpInputSchema(McpToolSchemas.setCategoryBaseLanguageInputSchema),
      annotations: { readOnlyHint: false },
    },
    async ({ categoryId, baseLanguage, expectedRevision }) =>
      run([PERMISSIONS.CATEGORY_MANAGE], async (user) => {
        const category = await withExpectedRevision(
          ENTITY_TYPES.CATEGORY,
          categoryId,
          expectedRevision,
          () => categoryService.updateBaseLanguage(categoryId, baseLanguage, user),
        );
        return {
          id: category.id,
          title: category.title,
          baseLanguage: category.baseLanguage,
          revision: await getRevision(ENTITY_TYPES.CATEGORY, categoryId),
        };
      }),
  );

  server.registerTool(
    "delete_category",
    {
      description:
        "Permanently delete an unused category after confirming its exact localized title and current revision. Categories assigned to courses cannot be deleted.",
      inputSchema: asMcpInputSchema(McpToolSchemas.deleteCategoryInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ categoryId, language, confirmTitle, expectedRevision }) =>
      run([PERMISSIONS.CATEGORY_MANAGE], async (user) => {
        await withExpectedRevision(
          ENTITY_TYPES.CATEGORY,
          categoryId,
          expectedRevision,
          async () => {
            const category = await categoryService.getCategoryById(categoryId, language);
            if (category.title !== confirmTitle)
              throw new ForbiddenException("Category title confirmation does not match");
            await categoryService.deleteCategory(categoryId, user);
          },
        );
        return { deletedId: categoryId };
      }),
  );
}
