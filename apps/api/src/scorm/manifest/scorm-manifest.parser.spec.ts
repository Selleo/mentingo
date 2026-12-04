import { renderScormManifest } from "../../../test/helpers/scorm-packages";

import { assertLaunchFilesExist, parseScormManifest } from "./scorm-manifest.parser";

import type { ScormManifestFixture } from "../../../test/helpers/scorm-packages";

const manifestWith = (overrides: Partial<ScormManifestFixture>) =>
  renderScormManifest({
    organizations: [
      { identifier: "ORG-1", items: [{ identifier: "ITEM-1", identifierRef: "RES-1" }] },
    ],
    resources: [{ identifier: "RES-1", scormType: "sco", href: "index.html" }],
    ...overrides,
  });

describe("parseScormManifest", () => {
  it("falls back to the first organization when the default one does not exist", () => {
    const manifest = parseScormManifest(
      manifestWith({
        defaultOrganization: "MISSING",
        organizations: [
          {
            identifier: "ORG-FIRST",
            title: "First",
            items: [{ identifier: "ITEM-1", identifierRef: "RES-1" }],
          },
          { identifier: "ORG-SECOND", items: [] },
        ],
      }),
      "imsmanifest.xml",
    );

    expect(manifest.organizationIdentifier).toBe("ORG-FIRST");
    expect(manifest.title).toBe("First");
  });

  it("strips query strings from resource hrefs and resolves dependency cycles once", () => {
    const manifest = parseScormManifest(
      manifestWith({
        resources: [
          {
            identifier: "RES-1",
            scormType: "sco",
            href: "index.html?lang=en",
            files: ["index.html"],
            dependencies: ["RES-2"],
          },
          { identifier: "RES-2", files: ["shared.js"], dependencies: ["RES-1"] },
        ],
      }),
      "imsmanifest.xml",
    );

    expect(manifest.scos).toHaveLength(1);
    expect(manifest.scos[0].href).toBe("index.html");
    expect(manifest.scos[0].files).toEqual(["index.html", "shared.js"]);
  });

  it("treats resources without a SCORM type as launchable", () => {
    const manifest = parseScormManifest(
      manifestWith({ resources: [{ identifier: "RES-1", href: "index.html" }] }),
      "imsmanifest.xml",
    );

    expect(manifest.scos.map((sco) => sco.resource.identifier)).toEqual(["RES-1"]);
  });

  it("launches the children of items that have no resource", () => {
    const manifest = parseScormManifest(
      manifestWith({
        organizations: [
          {
            identifier: "ORG-1",
            items: [
              {
                identifier: "FOLDER",
                children: [{ identifier: "CHILD", identifierRef: "RES-1", title: "Child" }],
              },
            ],
          },
        ],
      }),
      "imsmanifest.xml",
    );

    expect(manifest.scos.map((sco) => [sco.item.identifier, sco.item.parentIdentifier])).toEqual([
      ["CHILD", "FOLDER"],
    ]);
  });
});

describe("assertLaunchFilesExist", () => {
  it("accepts launch files whose href carries a query string", () => {
    const manifest = parseScormManifest(
      manifestWith({
        organizations: [
          {
            identifier: "ORG-1",
            items: [{ identifier: "ITEM-1", identifierRef: "RES-1", parameters: "?page=2" }],
          },
        ],
      }),
      "imsmanifest.xml",
    );

    expect(() => assertLaunchFilesExist(manifest, new Set(["index.html"]))).not.toThrow();
    expect(() => assertLaunchFilesExist(manifest, new Set(["other.html"]))).toThrow(
      "adminScorm.errors.launchFileMissing",
    );
  });
});
