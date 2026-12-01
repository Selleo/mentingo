import { ForbiddenException } from "@nestjs/common";
import { FEATURES, PERMISSIONS } from "@repo/shared";

import { asMcpInputSchema } from "./mcp-tool.schema";
import * as McpToolSchemas from "./mcp-tool.schemas";

import type { McpToolRegistrationContext } from "./mcp-tool-registration.types";
import type { McpServer } from "@modelcontextprotocol/server";

export function registerMcpQaTools(
  server: McpServer,
  { assertFeatureEnabled, qaService, run }: McpToolRegistrationContext,
): void {
  server.registerTool(
    "list_qa_entries",
    {
      description:
        "List editable Q&A entries in a language, with IDs and titles. Pages start at 1 and contain up to 50 entries.",
      inputSchema: asMcpInputSchema(McpToolSchemas.listQaEntriesInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ language, page }) =>
      run([PERMISSIONS.QA_MANAGE], async (user) => {
        await assertFeatureEnabled(FEATURES.QA);
        const entries = await qaService.getAllQA(language, user);
        const offset = ((page ?? 1) - 1) * 50;
        return {
          entries: entries.slice(offset, offset + 50).map((entry) => ({
            id: entry.id,
            title: entry.title,
            baseLanguage: entry.baseLanguage,
          })),
          total: entries.length,
          page: page ?? 1,
        };
      }),
  );

  server.registerTool(
    "get_qa_entry",
    {
      description: "Read one Q&A question and answer in the selected language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.getQaEntryInputSchema),
      annotations: { readOnlyHint: true },
    },
    async ({ qaId, language }) =>
      run([PERMISSIONS.QA_MANAGE], async (user) => {
        await assertFeatureEnabled(FEATURES.QA);
        return await qaService.getQA(qaId, language, user);
      }),
  );

  server.registerTool(
    "create_qa_entry",
    {
      description: "Create a Q&A question and answer in its base language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.createQaEntryInputSchema),
    },
    async ({ language, title, description }) =>
      run([PERMISSIONS.QA_MANAGE], async (user) => {
        await assertFeatureEnabled(FEATURES.QA);
        return await qaService.createQA({ language, title, description }, user);
      }),
  );

  server.registerTool(
    "update_qa_entry",
    {
      description: "Update a Q&A question or answer in an available language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.updateQaEntryInputSchema),
    },
    async ({ qaId, language, title, description }) =>
      run([PERMISSIONS.QA_MANAGE], async (user) => {
        await assertFeatureEnabled(FEATURES.QA);
        if (title === undefined && description === undefined)
          throw new ForbiddenException("No changes supplied");
        const updated = await qaService.updateQA({ title, description }, qaId, language, user);
        return { id: updated.id, language };
      }),
  );

  server.registerTool(
    "add_qa_language",
    {
      description: "Add a supported translation language to a Q&A entry.",
      inputSchema: asMcpInputSchema(McpToolSchemas.addQaLanguageInputSchema),
    },
    async ({ qaId, language }) =>
      run([PERMISSIONS.QA_MANAGE], async (user) => {
        await assertFeatureEnabled(FEATURES.QA);
        await qaService.createLanguage(qaId, language, user);
        return { qaId, addedLanguage: language };
      }),
  );

  server.registerTool(
    "remove_qa_language",
    {
      description: "Remove a non-base Q&A translation after confirming its language.",
      inputSchema: asMcpInputSchema(McpToolSchemas.removeQaLanguageInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ qaId, language, confirmLanguage }) =>
      run([PERMISSIONS.QA_MANAGE], async (user) => {
        await assertFeatureEnabled(FEATURES.QA);
        if (language !== confirmLanguage)
          throw new ForbiddenException("Language confirmation does not match");
        await qaService.deleteLanguage(qaId, language, user);
        return { qaId, removedLanguage: language };
      }),
  );

  server.registerTool(
    "delete_qa_entry",
    {
      description: "Permanently delete a Q&A entry after confirming its exact title.",
      inputSchema: asMcpInputSchema(McpToolSchemas.deleteQaEntryInputSchema),
      annotations: { destructiveHint: true, idempotentHint: false },
    },
    async ({ qaId, language, confirmTitle }) =>
      run([PERMISSIONS.QA_MANAGE], async (user) => {
        await assertFeatureEnabled(FEATURES.QA);
        const current = await qaService.getQA(qaId, language, user);
        if (current.title !== confirmTitle)
          throw new ForbiddenException("Title confirmation does not match");
        await qaService.deleteQA(qaId, user);
        return { deletedId: qaId };
      }),
  );
}
