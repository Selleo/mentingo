/** Builds a bounded image figure from structured data rather than model-authored lesson HTML. */
import { ConflictException } from "@nestjs/common";
import { load } from "cheerio";

import type { CourseImageLabels, PreparedCourseAuthoringApplication } from "./course-authoring.types";
import type { AuthoringOperation } from "./schema/course-authoring-operations.schema";

/** Escapes labels through the HTML parser and assigns the asset a stable top-level identity. */
export const authoringImageFigure = (
  payload: Extract<AuthoringOperation, { type: "lesson.image.insert" }>["payload"],
): string => {
  const $ = load("<figure><img></figure>", {}, false);
  $("figure").attr("data-authoring-block-id", payload.assetId);
  $("img")
    .attr("data-authoring-asset-id", payload.assetId)
    .attr("src", `authoring-asset:${payload.assetId}`)
    .attr("alt", payload.altText);
  if (payload.caption !== null)
    $("figure").append($("<figcaption></figcaption>").text(payload.caption));
  return $.html();
};

/** Reads explicit asset references without confusing labels or prose mentioning an image UUID. */
export const referencedAuthoringAssets = (operation: AuthoringOperation): ReadonlySet<string> => {
  const ids = new Set<string>();
  const visit = (value: unknown, key?: string): void => {
    if (typeof value === "string") {
      if (key === "assetId" || key?.endsWith("AssetId")) ids.add(value.toLowerCase());
      if (value.startsWith("authoring-asset:"))
        ids.add(value.slice("authoring-asset:".length).toLowerCase());
      if (value.includes("data-authoring-asset-id")) {
        const $ = load(value, {}, false);
        $("[data-authoring-asset-id]").each((_, element) => {
          const id = $(element).attr("data-authoring-asset-id");
          if (id) ids.add(id.toLowerCase());
        });
      }
    } else if (Array.isArray(value)) value.forEach((item) => visit(item));
    else if (value && typeof value === "object")
      Object.entries(value).forEach(([name, item]) => visit(item, name));
  };
  if ("payload" in operation) visit(operation.payload);
  return ids;
};

/** Match the picker's original upload checksum to a tenant-scoped authoring storage key.
 * Resolve only live figures in the operation language. A shared file with conflicting
 * descriptions needs an explicit choice, never a guess based on lesson order.
 */
export const originalCourseImageLabels = (
  operations: readonly AuthoringOperation[],
  sources: NonNullable<PreparedCourseAuthoringApplication["sourceImages"]>,
  resources: readonly { id: string; reference: string }[],
  lessons: readonly {
    id: string;
    description: Partial<Record<AuthoringOperation["language"], string>> | null;
  }[],
  tenantId: string,
): ReadonlyMap<string, CourseImageLabels> => {
  const labels = new Map<string, CourseImageLabels>();
  if (!resources.length) return labels;
  for (const operation of operations) {
    for (const assetId of referencedAuthoringAssets(operation)) {
      const source = sources[assetId];
      if (!source) continue;
      const ids = new Set(
        resources
          .filter(
            ({ reference }) =>
              reference.startsWith(`${tenantId}/course-authoring/`) &&
              reference.endsWith(`/${source.checksum}`),
          )
          .map(({ id }) => id),
      );
      for (const lesson of lessons) {
        const html = lesson.description?.[operation.language];
        if (!html || lesson.id === operation.targetId || !ids.size) continue;
        const $ = load(html, {}, false);
        for (const element of $('[data-node-type="image"][data-resource-id]').toArray()) {
          const image = $(element);
          const id = image.attr("data-resource-id");
          if (!id || !ids.has(id) || image.attr("data-src") !== `/api/lesson/lesson-resource/${id}`)
            continue;
          // An unrelated re-upload may need its own caption. The course picker uses
          // lesson-<resourceId>.<format>, while API clients can remove the source in this export.
          const picked = source.filename?.startsWith(`lesson-${id}.`);
          const removed = operations.some((edit) => {
            if (edit.language !== operation.language || edit.targetId !== lesson.id) return false;
            if (edit.type === "lesson.block.replace")
              return (
                image.closest("[data-authoring-block-id]").attr("data-authoring-block-id") ===
                  edit.payload.blockId && !edit.payload.html.includes(id)
              );
            return (
              (edit.type === "lesson.metadata.update" || edit.type === "lesson.update") &&
              "description" in edit.payload &&
              typeof edit.payload.description === "string" &&
              !edit.payload.description.includes(id)
            );
          });
          if (!picked && !removed) continue;
          const figure = image.closest("figure");
          const caption = figure.children("figcaption");
          const original = {
            removedResourceId: removed ? id : undefined,
            alt: image.attr("data-alt") ?? "",
            caption: caption.length ? caption.text() : null,
            credit: image.attr("data-commons-credit"),
          };
          const prior = labels.get(assetId);
          if (
            caption.length > 1 ||
            figure.find('[data-node-type="image"]').length > 1 ||
            (prior &&
              (prior.alt !== original.alt ||
                prior.caption !== original.caption ||
                prior.credit !== original.credit))
          )
            throw new ConflictException("courseAuthoring.errors.baselineChanged");
          labels.set(assetId, original);
        }
      }
    }
  }
  return labels;
};
