export const ARCHIVE_FAILURES = {
  MISSING: "is missing",
  CORRUPT: "is not a course archive",
} as const;

export const FAILED_COPY_CASES = [
  { archive: ARCHIVE_FAILURES.MISSING },
  { archive: ARCHIVE_FAILURES.CORRUPT },
] as const;

export const CORRUPT_ARCHIVE_BYTES = "this is not a zip archive";

export const ARCHIVE_CONTENT_TYPE = "application/zip";
