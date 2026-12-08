import { Readable } from "node:stream";

import type { FileStreamPayload } from "src/file/types/file-stream.type";

type StoredObject = { buffer: Buffer; contentType: string };

const createNoSuchKeyError = () =>
  Object.assign(new Error("No such key"), { name: "NoSuchKey", Code: "NoSuchKey" });

const readStream = async (stream: Readable) => {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
};

const sliceByRange = (buffer: Buffer, range?: string) => {
  const match = range?.match(/^bytes=(\d+)-(\d*)$/);
  if (!match) return buffer;

  const start = Number(match[1]);
  const end = match[2] ? Number(match[2]) + 1 : buffer.length;

  return buffer.subarray(start, end);
};

export class InMemoryS3Service {
  private readonly files = new Map<string, StoredObject>();
  private readonly multipartUploads = new Map<string, Map<number, Buffer>>();
  private readonly pendingContentTypes = new Map<string, string>();

  async uploadFile(fileBuffer: Buffer | Readable, key: string, contentType: string) {
    const buffer = Buffer.isBuffer(fileBuffer) ? fileBuffer : await readStream(fileBuffer);
    this.files.set(key, { buffer, contentType });
  }

  async copyFile(sourceKey: string, destinationKey: string, contentType?: string) {
    const source = this.getStoredObject(sourceKey);
    this.files.set(destinationKey, {
      buffer: source.buffer,
      contentType: contentType ?? source.contentType,
    });
  }

  async deleteFile(key: string) {
    this.files.delete(key);
  }

  async getFileBuffer(key: string) {
    return this.getStoredObject(key).buffer;
  }

  async getFileSize(key: string) {
    return this.getStoredObject(key).buffer.length;
  }

  async getFileStream(key: string, range?: string): Promise<FileStreamPayload> {
    const file = this.getStoredObject(key);
    const body = sliceByRange(file.buffer, range);

    return {
      stream: Readable.from(body),
      contentType: file.contentType,
      contentLength: body.length,
      acceptRanges: "bytes",
      statusCode: range ? 206 : 200,
    };
  }

  async createMultipartUpload(key: string, contentType: string) {
    const uploadId = `multipart:${key}`;
    this.multipartUploads.set(uploadId, new Map());
    this.files.delete(key);
    this.pendingContentTypes.set(uploadId, contentType);
    return { uploadId };
  }

  async uploadMultipartPart(_key: string, uploadId: string, partNumber: number, body: Buffer) {
    const parts = this.multipartUploads.get(uploadId);
    if (!parts) throw new Error(`Unknown multipart upload ${uploadId}`);

    parts.set(partNumber, Buffer.from(body));
    return `etag-${partNumber}`;
  }

  async completeMultipartUpload(
    key: string,
    uploadId: string,
    completedParts: Array<{ ETag: string; PartNumber: number }>,
  ) {
    const parts = this.multipartUploads.get(uploadId);
    if (!parts) throw new Error(`Unknown multipart upload ${uploadId}`);

    const buffer = Buffer.concat(
      [...completedParts]
        .sort((firstPart, secondPart) => firstPart.PartNumber - secondPart.PartNumber)
        .map((part) => {
          const partBody = parts.get(part.PartNumber);
          if (!partBody) throw new Error(`Missing multipart part ${part.PartNumber}`);
          return partBody;
        }),
    );

    this.files.set(key, {
      buffer,
      contentType: this.pendingContentTypes.get(uploadId) ?? "application/octet-stream",
    });
    this.multipartUploads.delete(uploadId);
    this.pendingContentTypes.delete(uploadId);
  }

  hasFile(key: string) {
    return this.files.has(key);
  }

  listKeys(prefix = "") {
    return [...this.files.keys()].filter((key) => key.startsWith(prefix)).sort();
  }

  setContentType(key: string, contentType: string) {
    const file = this.getStoredObject(key);
    this.files.set(key, { ...file, contentType });
  }

  clear() {
    this.files.clear();
    this.multipartUploads.clear();
    this.pendingContentTypes.clear();
  }

  private getStoredObject(key: string) {
    const file = this.files.get(key);
    if (!file) throw createNoSuchKeyError();
    return file;
  }
}
