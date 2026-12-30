import { ENTITY_TYPES } from "@repo/shared";
import { match } from "ts-pattern";

import { buildEntityResourceUrl } from "~/components/RichText/utils/buildEntityResourceUrl";
import { insertContentIntoEditor } from "~/components/RichText/utils/insertContentIntoEditor";
import {
  RICH_TEXT_RESOURCE_DISPLAY_MODE,
  RICH_TEXT_RESOURCE_TYPE,
  type InsertResourceArgs,
} from "~/components/RichText/utils/richTextResource.types";

const RICH_TEXT_EMBED_NODE_TYPE = {
  DOWNLOADABLE_FILE: "downloadableFile",
  PDF_PREVIEW: "pdfPreview",
} as const;

export const insertResourceIntoEditor = ({
  editor,
  resourceId,
  entityType,
  file,
  resourceType = RICH_TEXT_RESOURCE_TYPE.OTHER,
  displayMode = RICH_TEXT_RESOURCE_DISPLAY_MODE.PREVIEW,
  videoProvider,
  range,
}: InsertResourceArgs & { range?: { from: number; to: number } }) => {
  const insert = (content: Parameters<typeof insertContentIntoEditor>[1]) => {
    if (range) editor?.chain().focus().insertContentAt(range, content).run();
    else insertContentIntoEditor(editor, content);
  };
  if (resourceType === RICH_TEXT_RESOURCE_TYPE.AUDIO && entityType !== ENTITY_TYPES.LESSON) return;
  const resourceUrl = buildEntityResourceUrl(resourceId, entityType);

  return match(resourceType)
    .with(RICH_TEXT_RESOURCE_TYPE.IMAGE, () =>
      insert({
        type: RICH_TEXT_RESOURCE_TYPE.IMAGE,
        attrs: {
          src: resourceUrl,
          alt: file.name,
          resourceId,
        },
      }),
    )
    .with(RICH_TEXT_RESOURCE_TYPE.AUDIO, () =>
      insert({
        type: RICH_TEXT_RESOURCE_TYPE.AUDIO,
        attrs: { src: resourceUrl, name: file.name },
      }),
    )
    .with(RICH_TEXT_RESOURCE_TYPE.VIDEO, () =>
      insert({
        type: RICH_TEXT_RESOURCE_TYPE.VIDEO,
        attrs: { src: resourceUrl, sourceType: "internal", provider: videoProvider },
      }),
    )
    .with(RICH_TEXT_RESOURCE_TYPE.PRESENTATION, () =>
      match(displayMode)
        .with(RICH_TEXT_RESOURCE_DISPLAY_MODE.DOWNLOAD, () =>
          insert({
            type: RICH_TEXT_EMBED_NODE_TYPE.DOWNLOADABLE_FILE,
            attrs: {
              src: resourceUrl,
              name: file.name,
            },
          }),
        )
        .otherwise(() =>
          insert({
            type: RICH_TEXT_RESOURCE_TYPE.PRESENTATION,
            attrs: { src: resourceUrl, sourceType: "internal" },
          }),
        ),
    )
    .with(RICH_TEXT_RESOURCE_TYPE.PDF, () =>
      match(displayMode)
        .with(RICH_TEXT_RESOURCE_DISPLAY_MODE.PREVIEW, () =>
          insert({
            type: RICH_TEXT_EMBED_NODE_TYPE.PDF_PREVIEW,
            attrs: {
              src: resourceUrl,
              name: file.name,
            },
          }),
        )
        .otherwise(() =>
          insert({
            type: RICH_TEXT_EMBED_NODE_TYPE.DOWNLOADABLE_FILE,
            attrs: {
              src: resourceUrl,
              name: file.name,
            },
          }),
        ),
    )
    .with(RICH_TEXT_RESOURCE_TYPE.DOCUMENT, () =>
      insert({
        type: RICH_TEXT_EMBED_NODE_TYPE.DOWNLOADABLE_FILE,
        attrs: {
          src: resourceUrl,
          name: file.name,
        },
      }),
    )
    .otherwise(() =>
      insert(`<br /><a href="${resourceUrl}" data-resource-id="${resourceId}">${resourceUrl}</a>`),
    );
};
