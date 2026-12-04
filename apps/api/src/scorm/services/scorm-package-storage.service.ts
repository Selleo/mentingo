import { randomUUID } from "node:crypto";
import { PassThrough, type Readable } from "node:stream";

import { BadRequestException, Injectable } from "@nestjs/common";
import AdmZip from "adm-zip";
import * as unzipper from "unzipper";

import { S3Service } from "src/s3/s3.service";

import {
  assertLaunchFilesExist,
  assertScormPackageWithinLimits,
  isScormManifestPath,
  parseScormManifest,
} from "../manifest/scorm-manifest.parser";
import { PROMISE_SETTLED_STATUS } from "../promise-settled-status";
import {
  resolveScormContentType,
  resolveScormContentTypeFromFilename,
} from "../scorm-content-type";
import {
  getScormExtractedFileReference,
  getScormExtractedFilesReference,
  getScormManifestReference,
  getScormOriginalFileReference,
  getScormStagedUploadReference,
  normalizeScormRelativePath,
} from "../scorm-storage-paths";
import { SCORM_STREAMED_EXTRACTION_UPLOAD_CONCURRENCY } from "../scorm-tus-upload.constants";

import type {
  BufferedScormPackage,
  ParsedScormManifest,
  PreparedPackageArtifacts,
  QueuedScormPackageFile,
  ScormPackageArtifacts,
  StreamedScormPackageScan,
} from "../scorm.types";
import type { UUIDType } from "src/common";
import type { File as UnzipperFile } from "unzipper";

const DEFAULT_PACKAGE_MIME_TYPE = "application/zip";

@Injectable()
export class ScormPackageStorageService {
  constructor(private readonly s3Service: S3Service) {}

  async stagePackage(scormPackage: BufferedScormPackage, tenantId: UUIDType) {
    if (!scormPackage?.buffer?.length) {
      throw new BadRequestException("adminScorm.errors.packageRequired");
    }

    const packageId = randomUUID();
    const stagedFileReference = getScormStagedUploadReference(
      tenantId,
      packageId,
      scormPackage.originalname,
    );

    await this.s3Service.uploadFile(
      scormPackage.buffer,
      stagedFileReference,
      scormPackage.mimetype || DEFAULT_PACKAGE_MIME_TYPE,
    );

    const queuedPackage: QueuedScormPackageFile = {
      stagedFileReference,
      originalname: scormPackage.originalname,
      mimetype: scormPackage.mimetype,
      size: scormPackage.size,
    };

    return { packageId, queuedPackage };
  }

  async loadStagedPackage(queuedPackage: QueuedScormPackageFile): Promise<BufferedScormPackage> {
    const buffer = await this.s3Service.getFileBuffer(queuedPackage.stagedFileReference);

    return {
      buffer,
      originalname: queuedPackage.originalname,
      mimetype: queuedPackage.mimetype,
      size: queuedPackage.size,
    };
  }

  prepareBufferedPackage(
    scormPackage: BufferedScormPackage,
    tenantId: UUIDType,
    packageId: UUIDType,
  ): PreparedPackageArtifacts {
    const entries = new AdmZip(scormPackage.buffer).getEntries();

    if (!entries.length) throw new BadRequestException("adminScorm.errors.emptyPackage");

    const fileEntries = entries.filter((entry) => !entry.isDirectory);
    const filePaths = new Set(
      fileEntries.map((entry) => normalizeScormRelativePath(entry.entryName)),
    );

    assertScormPackageWithinLimits({
      fileCount: fileEntries.length,
      totalUncompressedSize: fileEntries.reduce((total, entry) => total + entry.header.size, 0),
    });

    const manifestEntry = fileEntries.find((entry) => isScormManifestPath(entry.entryName));

    if (!manifestEntry) throw new BadRequestException("adminScorm.errors.manifestMissing");

    const manifest = parseScormManifest(
      manifestEntry.getData().toString("utf-8"),
      manifestEntry.entryName,
    );

    assertLaunchFilesExist(manifest, filePaths);

    return {
      ...this.buildArtifactReferences(tenantId, packageId, scormPackage.originalname, manifest),
      entries,
      originalFile: scormPackage,
    };
  }

  async prepareStreamedPackage(
    queuedPackage: QueuedScormPackageFile,
    tenantId: UUIDType,
    packageId: UUIDType,
  ): Promise<ScormPackageArtifacts> {
    const scan = await this.scanStreamedPackage(queuedPackage.stagedFileReference);
    const manifest = parseScormManifest(scan.manifestXml, scan.manifestEntryName);

    assertLaunchFilesExist(manifest, scan.filePaths);

    return this.buildArtifactReferences(tenantId, packageId, queuedPackage.originalname, manifest);
  }

  async uploadBufferedPackageFiles(
    artifacts: PreparedPackageArtifacts,
    tenantId: UUIDType,
    uploadedReferences: string[],
  ) {
    await this.s3Service.uploadFile(
      artifacts.originalFile.buffer,
      artifacts.originalFileReference,
      artifacts.originalFile.mimetype || DEFAULT_PACKAGE_MIME_TYPE,
    );
    uploadedReferences.push(artifacts.originalFileReference);

    const uploadResults = await Promise.allSettled(
      artifacts.entries
        .filter((entry) => !entry.isDirectory)
        .map(async (entry) => {
          const fileBuffer = entry.getData();
          const reference = getScormExtractedFileReference(
            tenantId,
            artifacts.packageId,
            entry.entryName,
          );

          await this.s3Service.uploadFile(
            fileBuffer,
            reference,
            await resolveScormContentType(fileBuffer, entry.entryName),
          );
          uploadedReferences.push(reference);
        }),
    );

    this.throwFirstRejection(uploadResults);
  }

  async uploadStreamedPackageFiles(
    queuedPackage: QueuedScormPackageFile,
    tenantId: UUIDType,
    packageId: UUIDType,
    uploadedReferences: string[],
  ) {
    const originalFileReference = getScormOriginalFileReference(
      tenantId,
      packageId,
      queuedPackage.originalname,
    );

    await this.s3Service.copyFile(
      queuedPackage.stagedFileReference,
      originalFileReference,
      queuedPackage.mimetype || DEFAULT_PACKAGE_MIME_TYPE,
    );
    uploadedReferences.push(originalFileReference);

    const directory = await this.openStreamedZipDirectory(queuedPackage.stagedFileReference);

    await this.uploadStreamedZipEntries({
      entries: directory.files.filter((entry) => entry.type === "File"),
      uploadedReferences,
      tenantId,
      packageId,
    });
  }

  async deleteFiles(references: string[]) {
    if (!references.length) return;

    await Promise.allSettled(references.map((reference) => this.s3Service.deleteFile(reference)));
  }

  private buildArtifactReferences(
    tenantId: UUIDType,
    packageId: UUIDType,
    originalFilename: string,
    manifest: ParsedScormManifest,
  ): ScormPackageArtifacts {
    return {
      packageId,
      manifest,
      originalFileReference: getScormOriginalFileReference(tenantId, packageId, originalFilename),
      extractedFilesReference: getScormExtractedFilesReference(tenantId, packageId),
      manifestReference: getScormManifestReference(tenantId, packageId, manifest.manifestPath),
    };
  }

  private async scanStreamedPackage(
    stagedFileReference: string,
  ): Promise<StreamedScormPackageScan> {
    const filePaths = new Set<string>();
    let fileEntryCount = 0;
    let totalUncompressedSize = 0;
    let manifestXml: string | undefined;
    let manifestEntryName: string | undefined;

    const directory = await this.openStreamedZipDirectory(stagedFileReference);

    for (const entry of directory.files) {
      if (entry.type === "Directory") continue;

      const normalizedPath = normalizeScormRelativePath(entry.path);
      filePaths.add(normalizedPath);
      fileEntryCount += 1;
      totalUncompressedSize += entry.uncompressedSize ?? 0;

      assertScormPackageWithinLimits({ fileCount: fileEntryCount, totalUncompressedSize });

      if (!manifestXml && isScormManifestPath(normalizedPath)) {
        manifestEntryName = normalizedPath;
        manifestXml = (await entry.buffer()).toString("utf-8");
      }
    }

    if (!filePaths.size) throw new BadRequestException("adminScorm.errors.emptyPackage");

    if (!manifestXml || !manifestEntryName) {
      throw new BadRequestException("adminScorm.errors.manifestMissing");
    }

    return { filePaths, manifestXml, manifestEntryName };
  }

  private openStreamedZipDirectory(stagedFileReference: string) {
    return unzipper.Open.custom({
      size: () => this.s3Service.getFileSize(stagedFileReference),
      stream: (offset, length) => this.getRangeStream(stagedFileReference, offset, length),
    });
  }

  private getRangeStream(stagedFileReference: string, offset: number, length?: number) {
    const output = new PassThrough();
    const end = typeof length === "number" ? offset + length : "";

    this.s3Service
      .getFileStream(stagedFileReference, `bytes=${offset}-${end}`)
      .then(({ stream }) => {
        stream.on("error", (error) => output.destroy(error));
        stream.pipe(output);
      })
      .catch((error) => output.destroy(error));

    return output;
  }

  private async uploadStreamedZipEntries(params: {
    entries: UnzipperFile[];
    uploadedReferences: string[];
    tenantId: UUIDType;
    packageId: UUIDType;
  }) {
    let nextEntryIndex = 0;
    let uploadFailed = false;

    const uploadNextEntry = async () => {
      while (!uploadFailed && nextEntryIndex < params.entries.length) {
        const entry = params.entries[nextEntryIndex];
        nextEntryIndex += 1;

        const reference = getScormExtractedFileReference(
          params.tenantId,
          params.packageId,
          entry.path,
        );

        try {
          await this.s3Service.uploadFile(
            entry.stream() as Readable,
            reference,
            resolveScormContentTypeFromFilename(entry.path),
            entry.uncompressedSize,
          );
          params.uploadedReferences.push(reference);
        } catch (error) {
          uploadFailed = true;
          throw error;
        }
      }
    };

    const workerCount = Math.min(
      SCORM_STREAMED_EXTRACTION_UPLOAD_CONCURRENCY,
      params.entries.length,
    );

    this.throwFirstRejection(
      await Promise.allSettled(Array.from({ length: workerCount }, () => uploadNextEntry())),
    );
  }

  private throwFirstRejection(results: PromiseSettledResult<unknown>[]) {
    const rejection = results.find(
      (result): result is PromiseRejectedResult =>
        result.status === PROMISE_SETTLED_STATUS.REJECTED,
    );

    if (rejection) throw rejection.reason;
  }
}
