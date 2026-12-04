import { MAX_SCORM_EXTRACTED_FILE_COUNT } from "../scorm-package-limits";

import type { ScormManifestFixture } from "../../../test/helpers/scorm-packages";

export const SCORM_PACKAGE_KIND = {
  EMPTY_ARCHIVE: "empty_archive",
  WITHOUT_MANIFEST: "without_manifest",
  WITH_MANIFEST: "with_manifest",
  WITH_REPEATED_ENTRY: "with_repeated_entry",
} as const;

export type InvalidScormPackageScenario =
  | {
      reason: string;
      packageKind:
        | typeof SCORM_PACKAGE_KIND.EMPTY_ARCHIVE
        | typeof SCORM_PACKAGE_KIND.WITHOUT_MANIFEST;
      expectedMessage: string;
    }
  | {
      reason: string;
      packageKind: typeof SCORM_PACKAGE_KIND.WITH_MANIFEST;
      manifest: ScormManifestFixture;
      expectedMessage: string;
    }
  | {
      reason: string;
      packageKind: typeof SCORM_PACKAGE_KIND.WITH_REPEATED_ENTRY;
      repeatedEntryName: string;
      repeatCount: number;
      expectedMessage: string;
    };

export const SINGLE_SCO_MANIFEST: ScormManifestFixture = {
  defaultOrganization: "ORG-1",
  organizations: [
    {
      identifier: "ORG-1",
      title: "Fixture",
      items: [{ identifier: "ITEM-1", identifierRef: "RES-1", title: "SCO" }],
    },
  ],
  resources: [{ identifier: "RES-1", scormType: "sco", href: "index.html", files: ["index.html"] }],
};

export const SINGLE_SCO_PACKAGE_FILES = { "index.html": "<html><body>index</body></html>" };

const EMPTY_ARCHIVE_SCENARIO: InvalidScormPackageScenario = {
  reason: "an empty archive",
  packageKind: SCORM_PACKAGE_KIND.EMPTY_ARCHIVE,
  expectedMessage: "adminScorm.errors.emptyPackage",
};

const MISSING_LAUNCH_FILE_SCENARIO: InvalidScormPackageScenario = {
  reason: "a manifest whose launch file is missing",
  packageKind: SCORM_PACKAGE_KIND.WITH_MANIFEST,
  manifest: {
    ...SINGLE_SCO_MANIFEST,
    resources: [{ identifier: "RES-1", scormType: "sco", href: "missing.html" }],
  },
  expectedMessage: "adminScorm.errors.launchFileMissing",
};

export const INVALID_STREAMED_PACKAGES: InvalidScormPackageScenario[] = [
  EMPTY_ARCHIVE_SCENARIO,
  {
    reason: "a package without a manifest",
    packageKind: SCORM_PACKAGE_KIND.WITHOUT_MANIFEST,
    expectedMessage: "adminScorm.errors.manifestMissing",
  },
  MISSING_LAUNCH_FILE_SCENARIO,
  {
    reason: "more file entries than allowed under one repeated path",
    packageKind: SCORM_PACKAGE_KIND.WITH_REPEATED_ENTRY,
    repeatedEntryName: "a.txt",
    repeatCount: MAX_SCORM_EXTRACTED_FILE_COUNT,
    expectedMessage: "adminScorm.errors.tooManyFiles",
  },
];

export const INVALID_BUFFERED_PACKAGES: InvalidScormPackageScenario[] = [
  EMPTY_ARCHIVE_SCENARIO,
  {
    reason: "a manifest without an organization",
    packageKind: SCORM_PACKAGE_KIND.WITH_MANIFEST,
    manifest: { ...SINGLE_SCO_MANIFEST, organizations: [] },
    expectedMessage: "adminScorm.errors.organizationMissing",
  },
  {
    reason: "a manifest without launchable SCOs",
    packageKind: SCORM_PACKAGE_KIND.WITH_MANIFEST,
    manifest: {
      ...SINGLE_SCO_MANIFEST,
      resources: [{ identifier: "RES-1", scormType: "asset", href: "index.html" }],
    },
    expectedMessage: "adminScorm.errors.scoMissing",
  },
  {
    reason: "a resource without an identifier",
    packageKind: SCORM_PACKAGE_KIND.WITH_MANIFEST,
    manifest: {
      ...SINGLE_SCO_MANIFEST,
      resources: [
        { identifier: "RES-1", scormType: "sco", href: "index.html" },
        { scormType: "asset", href: "index.html" },
      ],
    },
    expectedMessage: "adminScorm.errors.resourceIdentifierMissing",
  },
  {
    reason: "an item without an identifier",
    packageKind: SCORM_PACKAGE_KIND.WITH_MANIFEST,
    manifest: {
      ...SINGLE_SCO_MANIFEST,
      organizations: [
        { identifier: "ORG-1", items: [{ identifierRef: "RES-1", title: "Anonymous" }] },
      ],
    },
    expectedMessage: "adminScorm.errors.itemIdentifierMissing",
  },
  MISSING_LAUNCH_FILE_SCENARIO,
  {
    reason: "a resource pointing outside the package",
    packageKind: SCORM_PACKAGE_KIND.WITH_MANIFEST,
    manifest: {
      ...SINGLE_SCO_MANIFEST,
      resources: [
        { identifier: "RES-1", scormType: "sco", href: "https://evil.example/index.html" },
      ],
    },
    expectedMessage: "adminScorm.errors.externalPackagePath",
  },
  {
    reason: "a resource escaping the package root",
    packageKind: SCORM_PACKAGE_KIND.WITH_MANIFEST,
    manifest: {
      ...SINGLE_SCO_MANIFEST,
      resources: [{ identifier: "RES-1", scormType: "sco", href: "../index.html" }],
    },
    expectedMessage: "adminScorm.errors.invalidPackagePath",
  },
];

export const NESTED_MANIFEST_PACKAGE = {
  manifestPath: "course/imsmanifest.xml",
  manifest: {
    defaultOrganization: "ORG-MAIN",
    organizations: [
      {
        identifier: "ORG-IGNORED",
        title: "Ignored",
        items: [{ identifier: "IGNORED", identifierRef: "RES-INTRO", title: "Ignored" }],
      },
      {
        identifier: "ORG-MAIN",
        title: "Main",
        items: [
          {
            identifier: "MODULE-1",
            title: "Module",
            children: [
              {
                identifier: "ITEM-INTRO",
                identifierRef: "RES-INTRO",
                title: "Intro",
                parameters: "?page=1",
              },
              { identifier: "ITEM-ASSET", identifierRef: "RES-ASSET", title: "Asset" },
            ],
          },
          { identifier: "ITEM-QUIZ", identifierRef: "RES-QUIZ" },
        ],
      },
    ],
    resources: [
      {
        identifier: "RES-INTRO",
        scormType: "sco",
        xmlBase: "intro/",
        href: "start.html",
        files: ["start.html"],
        dependencies: ["RES-SHARED"],
      },
      { identifier: "RES-SHARED", scormType: "asset", files: ["shared/api.js"] },
      { identifier: "RES-ASSET", scormType: "asset", href: "shared/api.js" },
      { identifier: "RES-QUIZ", href: "quiz.html" },
    ],
  } satisfies ScormManifestFixture,
  files: {
    "course/intro/start.html": "<html>intro</html>",
    "course/shared/api.js": "window.api = true;",
    "course/quiz.html": "<html>quiz</html>",
  },
  expectedScos: [
    {
      identifier: "ITEM-INTRO",
      title: "Intro",
      href: "course/intro/start.html",
      parameters: "?page=1",
      parentIdentifier: "MODULE-1",
      organizationIdentifier: "ORG-MAIN",
      resourceMetadataJson: { files: ["course/intro/start.html", "course/shared/api.js"] },
    },
    {
      identifier: "ITEM-QUIZ",
      title: "ITEM-QUIZ",
      href: "course/quiz.html",
      parameters: null,
      parentIdentifier: null,
      organizationIdentifier: "ORG-MAIN",
      resourceMetadataJson: { files: ["course/quiz.html"] },
    },
  ],
  expectedFirstLaunchSuffix: "/course/intro/start.html?page=1",
};
