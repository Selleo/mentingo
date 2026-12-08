import sharp from "sharp";

export type UploadFixture = {
  filename: string;
  contentType: string;
  body: Buffer;
};

export async function createPngUploadFixture(): Promise<UploadFixture> {
  const body = await sharp({
    create: { width: 32, height: 32, channels: 4, background: "#2870a0" },
  })
    .png()
    .toBuffer();

  return { filename: "image.png", contentType: "image/png", body };
}

export const PDF_UPLOAD_FIXTURE: UploadFixture = {
  filename: "document.pdf",
  contentType: "application/pdf",
  body: Buffer.from(
    "JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFI+PgplbmRvYmoKMiAwIG9iago8PC9UeXBlL1BhZ2VzL0NvdW50IDAvS2lkc1tdPj4KZW5kb2JqCnhyZWYKMCAzCjAwMDAwMDAwMDAgNjU1MzUgZgowMDAwMDAwMDA5IDAwMDAwIG4KMDAwMDAwMDA1OCAwMDAwMCBuCnRyYWlsZXI8PC9TaXplIDMvUm9vdCAxIDAgUj4+CnN0YXJ0eHJlZgoxMTYKJSVFT0Y=",
    "base64",
  ),
};

export const MP4_UPLOAD_FIXTURE: UploadFixture = {
  filename: "lesson-video.mp4",
  contentType: "video/mp4",
  body: Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x18]),
    Buffer.from("ftypmp42"),
    Buffer.alloc(12),
  ]),
};
