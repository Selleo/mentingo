const FILE_SIGNATURES = [
  {
    offset: 0,
    signature: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    fileType: { ext: "png", mime: "image/png" },
  },
  {
    offset: 0,
    signature: Buffer.from("%PDF-"),
    fileType: { ext: "pdf", mime: "application/pdf" },
  },
  {
    offset: 4,
    signature: Buffer.from("ftyp"),
    fileType: { ext: "mp4", mime: "video/mp4" },
  },
] as const;

const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const WORD_DOCUMENT_ENTRY = Buffer.from("word/document.xml");
const DOCX_FILE_TYPE = {
  ext: "docx",
  mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/**
 * Stands in for `src/file/validation/detectFileType` in the e2e runner, which cannot load the
 * ESM-only `file-type` package without `--experimental-vm-modules`. Wire it with
 * `jest.mock("src/file/validation/detectFileType", () => jest.requireActual("<this file>"))`.
 * Like `file-type`, it recognizes a ZIP archive as DOCX when it holds a Word document entry.
 */
export async function detectFileType(buffer: Buffer) {
  const isWordDocument =
    buffer.subarray(0, ZIP_SIGNATURE.length).equals(ZIP_SIGNATURE) &&
    buffer.includes(WORD_DOCUMENT_ENTRY);

  if (isWordDocument) return DOCX_FILE_TYPE;

  const matchingSignature = FILE_SIGNATURES.find(({ offset, signature }) =>
    buffer.subarray(offset, offset + signature.length).equals(signature),
  );

  return matchingSignature?.fileType;
}
