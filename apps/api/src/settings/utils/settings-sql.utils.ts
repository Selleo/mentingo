import { sql } from "drizzle-orm";

import { settings } from "src/storage/schema";

import type { SQL } from "drizzle-orm";

/** Sets one key of a settings document, keeping every other key. `undefined` is stored as null. */
export const setSettingsValue = (settingKey: string, value: unknown): SQL =>
  sql`jsonb_set(${settings.settings}, ARRAY[${settingKey}]::text[], ${JSON.stringify(
    value ?? null,
  )}::text::jsonb, true)`;

/** Flips a boolean key in the database, so concurrent toggles cannot overwrite each other. */
export const toggleSettingsValue = (settingKey: string, valueWhenMissing: boolean): SQL =>
  sql`jsonb_set(${settings.settings}, ARRAY[${settingKey}]::text[], to_jsonb(NOT COALESCE((${
    settings.settings
  }->>${settingKey}::text)::boolean, ${valueWhenMissing})), true)`;

/** Shallow-merges `values` into a settings document; keys left out keep their stored value. */
export const mergeSettingsValues = (values: Record<string, unknown>): SQL =>
  sql`${settings.settings} || ${JSON.stringify(values)}::text::jsonb`;

export const settingsWithoutKey = (settingKey: string): SQL =>
  sql`${settings.settings} - ${settingKey}::text`;
