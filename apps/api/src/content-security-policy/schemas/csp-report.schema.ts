import { type Static, Type } from "@sinclair/typebox";

import { CSP_REPORT_MAX_BATCH_SIZE } from "../content-security-policy.constants";

// Only the fields that are logged are declared; browsers send more, which are accepted and ignored.
const cspViolationSchema = Type.Object({
  "document-uri": Type.Optional(Type.String()),
  "blocked-uri": Type.Optional(Type.String()),
  "violated-directive": Type.Optional(Type.String()),
  "effective-directive": Type.Optional(Type.String()),
  documentURL: Type.Optional(Type.String()),
  blockedURL: Type.Optional(Type.String()),
  effectiveDirective: Type.Optional(Type.String()),
});

/** A legacy `report-uri` body, or a Reporting API batch. */
export const cspReportBodySchema = Type.Union([
  Type.Object({ "csp-report": cspViolationSchema }),
  Type.Array(Type.Object({ type: Type.String(), body: cspViolationSchema }), {
    maxItems: CSP_REPORT_MAX_BATCH_SIZE,
  }),
]);

export type CspReportBody = Static<typeof cspReportBodySchema>;
export type CspViolation = Static<typeof cspViolationSchema>;
