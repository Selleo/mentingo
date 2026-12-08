import path from "node:path";

import { BadRequestException } from "@nestjs/common";
import { load as loadHtml } from "cheerio";

import {
  MAX_SCORM_EXTRACTED_FILE_COUNT,
  MAX_SCORM_TOTAL_UNCOMPRESSED_SIZE_BYTES,
} from "../scorm-package-limits";
import { joinScormRelativePath, normalizeScormRelativePath } from "../scorm-storage-paths";

import type {
  ParsedScormManifest,
  ScormItemManifest,
  ScormResourceManifest,
  ScormScoManifest,
} from "../scorm.types";

type ManifestDocument = ReturnType<typeof loadHtml>;
type ManifestElement = Parameters<ManifestDocument>[0];

const MANIFEST_FILENAME = "imsmanifest.xml";

export const isScormManifestPath = (entryPath: string) =>
  path.posix.basename(entryPath.toLowerCase()) === MANIFEST_FILENAME;

export const assertScormPackageWithinLimits = (params: {
  fileCount: number;
  totalUncompressedSize: number;
}) => {
  if (params.fileCount > MAX_SCORM_EXTRACTED_FILE_COUNT) {
    throw new BadRequestException("adminScorm.errors.tooManyFiles");
  }

  if (params.totalUncompressedSize > MAX_SCORM_TOTAL_UNCOMPRESSED_SIZE_BYTES) {
    throw new BadRequestException("adminScorm.errors.packageTooLarge");
  }
};

export const assertLaunchFilesExist = (manifest: ParsedScormManifest, filePaths: Set<string>) => {
  for (const sco of manifest.scos) {
    if (!filePaths.has(stripUrlSuffix(sco.href))) {
      throw new BadRequestException("adminScorm.errors.launchFileMissing");
    }
  }
};

export const parseScormManifest = (
  manifestXml: string,
  rawManifestPath: string,
): ParsedScormManifest => {
  const document = loadManifestDocument(manifestXml);
  const manifestPath = normalizeScormRelativePath(rawManifestPath);
  const manifestDirectory = path.posix.dirname(manifestPath);
  const manifestBasePath = manifestDirectory === "." ? "" : manifestDirectory;
  const manifestElement = document("manifest").first();
  const defaultOrganizationIdentifier =
    document("organizations").first().attr("default") || undefined;
  const selectedOrganization = selectOrganization(document, defaultOrganizationIdentifier);

  if (!selectedOrganization.length) {
    throw new BadRequestException("adminScorm.errors.organizationMissing");
  }

  const resources = parseResources(document, manifestBasePath);
  const resourceMap = new Map(resources.map((resource) => [resource.identifier, resource]));
  const items = selectedOrganization
    .children("item")
    .toArray()
    .map((item) => parseItem(document, item));
  const scos = collectLaunchableScos(items, resourceMap);

  if (!scos.length) {
    throw new BadRequestException("adminScorm.errors.scoMissing");
  }

  return {
    manifestPath,
    manifestIdentifier: manifestElement.attr("identifier") || undefined,
    version: manifestElement.children("metadata").children("schemaversion").first().text().trim(),
    defaultOrganizationIdentifier,
    organizationIdentifier: selectedOrganization.attr("identifier") || undefined,
    title:
      selectedOrganization.children("title").first().text().trim() ||
      manifestElement.attr("identifier") ||
      "SCORM package",
    resources,
    items,
    scos,
  };
};

const loadManifestDocument = (manifestXml: string) => {
  try {
    return loadHtml(manifestXml, { xmlMode: true });
  } catch {
    throw new BadRequestException("adminScorm.errors.manifestInvalid");
  }
};

const stripUrlSuffix = (href: string) => href.split(/[?#]/)[0];

const selectOrganization = (document: ManifestDocument, defaultIdentifier?: string) => {
  if (defaultIdentifier) {
    const defaultOrganization = document(`organization[identifier="${defaultIdentifier}"]`).first();
    if (defaultOrganization.length) return defaultOrganization;
  }

  return document("organization").first();
};

const readScormType = (resource: { attr(name: string): string | undefined }) =>
  resource.attr("adlcp:scormtype") ||
  resource.attr("adlcp:scormType") ||
  resource.attr("scormtype") ||
  undefined;

const parseResources = (
  document: ManifestDocument,
  manifestBasePath: string,
): ScormResourceManifest[] =>
  document("resources > resource")
    .toArray()
    .map((resourceElement) => {
      const resource = document(resourceElement);
      const identifier = resource.attr("identifier");

      if (!identifier) {
        throw new BadRequestException("adminScorm.errors.resourceIdentifierMissing");
      }

      const xmlBase = resource.attr("xml:base") || resource.attr("base") || undefined;
      const hrefPath = stripUrlSuffix(resource.attr("href") ?? "");
      const resourceBasePath =
        manifestBasePath || xmlBase ? joinScormRelativePath(manifestBasePath, xmlBase) : "";

      const files = resource
        .children("file")
        .toArray()
        .map((fileElement) => document(fileElement).attr("href"))
        .filter((fileHref): fileHref is string => Boolean(fileHref))
        .map((fileHref) => joinScormRelativePath(resourceBasePath, fileHref));

      const dependencies = resource
        .children("dependency")
        .toArray()
        .map((dependencyElement) => document(dependencyElement).attr("identifierref"))
        .filter((identifierRef): identifierRef is string => Boolean(identifierRef));

      return {
        identifier,
        type: resource.attr("type") || undefined,
        scormType: readScormType(resource),
        href: hrefPath ? joinScormRelativePath(resourceBasePath, hrefPath) : undefined,
        xmlBase,
        files,
        dependencies,
      };
    });

const parseItem = (
  document: ManifestDocument,
  itemElement: ManifestElement,
  parentIdentifier?: string,
): ScormItemManifest => {
  const item = document(itemElement);
  const identifier = item.attr("identifier");

  if (!identifier) {
    throw new BadRequestException("adminScorm.errors.itemIdentifierMissing");
  }

  return {
    identifier,
    identifierRef: item.attr("identifierref") || undefined,
    title: item.children("title").first().text().trim() || identifier,
    parameters: item.attr("parameters") || undefined,
    isVisible: item.attr("isvisible") !== "false",
    parentIdentifier,
    children: item
      .children("item")
      .toArray()
      .map((child) => parseItem(document, child, identifier)),
  };
};

const isLaunchableResource = (
  resource?: ScormResourceManifest,
): resource is ScormResourceManifest & {
  href: string;
} => {
  const scormType = resource?.scormType?.toLowerCase();
  return Boolean(resource?.href) && (!scormType || scormType === "sco");
};

const collectLaunchableScos = (
  items: ScormItemManifest[],
  resourceMap: Map<string, ScormResourceManifest>,
) => {
  const scos: ScormScoManifest[] = [];

  const visit = (item: ScormItemManifest) => {
    const resource = item.identifierRef ? resourceMap.get(item.identifierRef) : undefined;

    if (isLaunchableResource(resource)) {
      scos.push({
        item,
        resource,
        href: resource.href,
        launchPath: `${resource.href}${item.parameters ?? ""}`,
        files: resolveResourceFiles(resource, resourceMap),
        displayOrder: scos.length + 1,
      });
    }

    item.children.forEach(visit);
  };

  items.forEach(visit);

  return scos;
};

const resolveResourceFiles = (
  resource: ScormResourceManifest,
  resourceMap: Map<string, ScormResourceManifest>,
  visited = new Set<string>(),
): string[] => {
  if (visited.has(resource.identifier)) return [];

  visited.add(resource.identifier);

  const dependencyFiles = resource.dependencies.flatMap((dependencyIdentifier) => {
    const dependency = resourceMap.get(dependencyIdentifier);
    return dependency ? resolveResourceFiles(dependency, resourceMap, visited) : [];
  });
  const resourceFiles = resource.href ? [resource.href, ...resource.files] : resource.files;

  return [...new Set([...resourceFiles, ...dependencyFiles])];
};
