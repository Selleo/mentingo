import { sql } from "drizzle-orm";

import { settings } from "src/storage/schema";

import type { SQL } from "drizzle-orm";

/** Sets one key of a settings document, keeping every other key. */
export const setSettingsValue = (settingKey: string, value: unknown): SQL =>
  sql`jsonb_set(${settings.settings}, ARRAY[${settingKey}]::text[], ${JSON.stringify(
    value,
  )}::text::jsonb, true)`;

/** Shallow-merges `values` into a settings document; keys left out keep their stored value. */
export const mergeSettingsValues = (values: Record<string, unknown>): SQL =>
  sql`${settings.settings} || ${JSON.stringify(values)}::text::jsonb`;

export const settingsWithoutKey = (settingKey: string): SQL =>
  sql`${settings.settings} - ${settingKey}::text`;
