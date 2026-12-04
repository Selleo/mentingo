import AdmZip from "adm-zip";

export const SCORM_FIXTURE_FILENAME = "minimal-scorm.zip";

type ScormManifestResource = {
  identifier?: string;
  href?: string;
  scormType?: string;
  xmlBase?: string;
  files?: string[];
  dependencies?: string[];
};

type ScormManifestItem = {
  identifier?: string;
  identifierRef?: string;
  title?: string;
  parameters?: string;
  children?: ScormManifestItem[];
};

type ScormManifestOrganization = {
  identifier: string;
  title?: string;
  items: ScormManifestItem[];
};

export type ScormManifestFixture = {
  identifier?: string;
  defaultOrganization?: string;
  organizations: ScormManifestOrganization[];
  resources: ScormManifestResource[];
};

const optionalAttribute = (name: string, value?: string) =>
  value === undefined ? "" : ` ${name}="${value}"`;

const renderItem = (item: ScormManifestItem): string =>
  `<item${optionalAttribute("identifier", item.identifier)}${optionalAttribute(
    "identifierref",
    item.identifierRef,
  )}${optionalAttribute("parameters", item.parameters)}>${
    item.title === undefined ? "" : `<title>${item.title}</title>`
  }${(item.children ?? []).map(renderItem).join("")}</item>`;

const renderResource = (resource: ScormManifestResource) =>
  `<resource${optionalAttribute(
    "identifier",
    resource.identifier,
  )} type="webcontent"${optionalAttribute(
    "adlcp:scormtype",
    resource.scormType,
  )}${optionalAttribute("href", resource.href)}${optionalAttribute(
    "xml:base",
    resource.xmlBase,
  )}>${(resource.files ?? []).map((file) => `<file href="${file}" />`).join("")}${(
    resource.dependencies ?? []
  )
    .map((dependency) => `<dependency identifierref="${dependency}" />`)
    .join("")}</resource>`;

export const renderScormManifest = (
  manifest: ScormManifestFixture,
) => `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${manifest.identifier ?? "mentingo-scorm-fixture"}" version="1.2"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations${optionalAttribute("default", manifest.defaultOrganization)}>
    ${manifest.organizations
      .map(
        (organization) =>
          `<organization identifier="${organization.identifier}">${
            organization.title === undefined ? "" : `<title>${organization.title}</title>`
          }${organization.items.map(renderItem).join("")}</organization>`,
      )
      .join("")}
  </organizations>
  <resources>${manifest.resources.map(renderResource).join("")}</resources>
</manifest>`;

export const buildScormZip = (files: Record<string, string>) => {
  const zip = new AdmZip();
  for (const [entryName, content] of Object.entries(files)) {
    zip.addFile(entryName, Buffer.from(content));
  }
  return zip.toBuffer();
};

const html = (title: string, body: string) =>
  `<!doctype html><html><head><title>${title}</title></head><body>${body}</body></html>`;

export const buildMinimalScormPackage = () =>
  buildScormZip({
    "imsmanifest.xml": renderScormManifest({
      identifier: "mentingo-minimal-scorm",
      defaultOrganization: "ORG-1",
      organizations: [
        {
          identifier: "ORG-1",
          title: "Minimal SCORM Course",
          items: [{ identifier: "ITEM-1", identifierRef: "RES-1", title: "Launchable SCO" }],
        },
      ],
      resources: [
        {
          identifier: "RES-1",
          scormType: "sco",
          href: "index.html",
          files: ["index.html", "scripts/runtime.js"],
        },
      ],
    }),
    "index.html": html("SCO", "SCORM index"),
    "scripts/runtime.js": "window.__SCORM_FIXTURE__ = true;",
  });

export const buildMultiScoScormPackage = () =>
  buildScormZip({
    "imsmanifest.xml": renderScormManifest({
      identifier: "mentingo-multi-scorm",
      defaultOrganization: "ORG-1",
      organizations: [
        {
          identifier: "ORG-1",
          title: "Multi SCO SCORM Lesson",
          items: [
            { identifier: "ITEM-1", identifierRef: "RES-1", title: "Quiz SCO" },
            { identifier: "ITEM-2", identifierRef: "RES-2", title: "Summary SCO" },
          ],
        },
      ],
      resources: [
        { identifier: "RES-1", scormType: "sco", href: "quiz.html", files: ["quiz.html"] },
        { identifier: "RES-2", scormType: "sco", href: "summary.html", files: ["summary.html"] },
      ],
    }),
    "quiz.html": html("Quiz SCO", "Quiz"),
    "summary.html": html("Summary SCO", "Summary"),
  });

export const buildPackageWithoutManifest = () =>
  buildScormZip({ "index.html": html("Missing", "missing manifest") });

export const buildEmptyZip = () => new AdmZip().toBuffer();

export const buildScormZipWithRepeatedEntry = (
  files: Record<string, string>,
  repeatedEntryName: string,
  repeatCount: number,
) => {
  const zip = new AdmZip(buildScormZip(files));
  const repeatedEntryPrefix = `${repeatedEntryName}.repeat-`;

  for (let index = 0; index < repeatCount; index += 1) {
    zip.addFile(`${repeatedEntryPrefix}${index}`, Buffer.alloc(0));
  }

  zip
    .getEntries()
    .filter((entry) => entry.entryName.startsWith(repeatedEntryPrefix))
    .forEach((entry) => {
      entry.entryName = repeatedEntryName;
    });

  return zip.toBuffer();
};
