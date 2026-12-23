import { Readable } from "stream";

import { S3Service } from "src/s3/s3.service";

import type { Provider } from "@nestjs/common";

export type StoredObjectFixture = {
  body: Buffer;
  contentType: string;
  etag: string;
};

export type S3ServiceDouble = {
  isConfigured: jest.Mock;
  uploadFile: jest.Mock;
  deleteFile: jest.Mock;
  getSignedUrl: jest.Mock;
  getFileExists: jest.Mock;
  getFileContent: jest.Mock;
  getFileStream: jest.Mock;
  createMultipartUpload: jest.Mock;
  uploadMultipartPart: jest.Mock;
  completeMultipartUpload: jest.Mock;
  abortMultipartUpload: jest.Mock;
};

export const createS3ServiceDouble = (): S3ServiceDouble => ({
  isConfigured: jest.fn(),
  uploadFile: jest.fn(),
  deleteFile: jest.fn(),
  getSignedUrl: jest.fn(),
  getFileExists: jest.fn(),
  getFileContent: jest.fn(),
  getFileStream: jest.fn(),
  createMultipartUpload: jest.fn(),
  uploadMultipartPart: jest.fn(),
  completeMultipartUpload: jest.fn(),
  abortMultipartUpload: jest.fn(),
});

export const provideS3ServiceDouble = (s3ServiceDouble: S3ServiceDouble): Provider => ({
  provide: S3Service,
  useValue: s3ServiceDouble,
});

/** Resets every stubbed call and serves `storedObject` for any key, as an empty bucket that accepts writes. */
export function resetS3ServiceDouble(
  s3ServiceDouble: S3ServiceDouble,
  storedObject: StoredObjectFixture,
) {
  Object.values(s3ServiceDouble).forEach((stubbedMethod) => stubbedMethod.mockReset());

  s3ServiceDouble.isConfigured.mockReturnValue(true);
  s3ServiceDouble.uploadFile.mockResolvedValue(undefined);
  s3ServiceDouble.deleteFile.mockResolvedValue(undefined);
  s3ServiceDouble.getSignedUrl.mockImplementation(
    async (storageKey: string) => `https://storage.example.test/${storageKey}`,
  );
  s3ServiceDouble.getFileExists.mockResolvedValue(true);
  s3ServiceDouble.getFileContent.mockResolvedValue(storedObject.body.toString());
  s3ServiceDouble.getFileStream.mockImplementation(async () => ({
    stream: Readable.from(storedObject.body),
    contentType: storedObject.contentType,
    contentLength: storedObject.body.length,
    acceptRanges: "bytes",
    etag: storedObject.etag,
  }));
  s3ServiceDouble.createMultipartUpload.mockImplementation(async (storageKey: string) => ({
    uploadId: `multipart-${storageKey}`,
  }));
  s3ServiceDouble.uploadMultipartPart.mockImplementation(
    async (_storageKey: string, _uploadId: string, partNumber: number) => `"part-${partNumber}"`,
  );
  s3ServiceDouble.completeMultipartUpload.mockResolvedValue(undefined);
  s3ServiceDouble.abortMultipartUpload.mockResolvedValue(undefined);
}
