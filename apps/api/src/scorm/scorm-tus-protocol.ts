import { BadRequestException } from "@nestjs/common";
import { MAX_SCORM_PACKAGE_SIZE_BYTES } from "@repo/shared";

import { SCORM_TUS_EXPOSED_HEADERS, SCORM_TUS_VERSION } from "./scorm-tus-upload.constants";

import type { Request, Response } from "express";

export const assertSupportedTusVersion = (request: Request) => {
  if (request.headers["tus-resumable"] !== SCORM_TUS_VERSION) {
    throw new BadRequestException("adminScorm.errors.unsupportedTusVersion");
  }
};

export const parseTusMetadata = (header?: string): Record<string, string> => {
  if (!header) return {};

  return Object.fromEntries(
    header.split(",").map((pair) => {
      const [key, encodedValue] = pair.trim().split(" ");
      return [key, encodedValue ? Buffer.from(encodedValue, "base64").toString("utf8") : ""];
    }),
  );
};

export const setTusHeaders = (response: Response, extraHeaders: Record<string, string> = {}) => {
  response.set({
    "Tus-Resumable": SCORM_TUS_VERSION,
    "Tus-Version": SCORM_TUS_VERSION,
    "Tus-Extension": "creation",
    "Tus-Max-Size": String(MAX_SCORM_PACKAGE_SIZE_BYTES),
    "Access-Control-Expose-Headers": SCORM_TUS_EXPOSED_HEADERS,
    ...extraHeaders,
  });
};
