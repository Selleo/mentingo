import { sql } from "drizzle-orm";

import type { SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

export const toUtcIsoTimestamp = (timestamp: SQL) =>
  sql<string | null>`to_char(${timestamp} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

export const getActivityLoginMethod = (metadata: AnyPgColumn) =>
  sql<string>`${metadata} -> 'context' ->> 'method'`;
