import { randomUUID } from "node:crypto";

import { SUPPORTED_LANGUAGES } from "@repo/shared";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "src/storage/schema";

import { LiveCreatorsRepository } from "./live-creators.repository";

import type { CurrentUserType } from "src/common/types/current-user.type";

const databaseUrl = process.env.CREATOR_INTEGRATION_DATABASE_URL;

(databaseUrl ? describe : describe.skip)("creator projection persistence", () => {
  it("preserves arrays through PostgreSQL and can reopen older string projections", async () => {
    if (!databaseUrl) throw new Error("Missing creator integration database");
    const client = postgres(databaseUrl, { max: 1 });
    const actor: CurrentUserType = {
      tenantId: randomUUID(),
      userId: randomUUID(),
      roleSlugs: [],
      permissions: [],
      email: "author@example.test",
    };
    try {
      await client`CREATE TEMP TABLE live_creator_sessions
        (LIKE public.live_creator_sessions INCLUDING DEFAULTS INCLUDING INDEXES)`;
      const repository = new LiveCreatorsRepository(drizzle(client, { schema }));
      const input = { commandId: randomUUID(), language: SUPPORTED_LANGUAGES.EN, brief: "Draft" };
      const baseline = { brief: input.brief, items: [] };
      const session = await repository.open("automations", input, actor, baseline);
      await repository.storeProjectedItems(session.id, actor, []);
      const [row] = await client`SELECT jsonb_typeof(baseline->'projectedItems') AS kind
        FROM pg_temp.live_creator_sessions WHERE id = ${session.id}`;
      expect(row.kind).toBe("array");
      await client`UPDATE pg_temp.live_creator_sessions
        SET baseline = jsonb_set(baseline, '{projectedItems}', to_jsonb('[]'::text))`;
      expect(
        (await repository.owned(session.id, "automations", actor)).baseline.projectedItems,
      ).toEqual([]);
      expect(
        (await repository.open("automations", input, actor, baseline)).baseline.projectedItems,
      ).toEqual([]);
    } finally {
      await client.end();
    }
  });
});
