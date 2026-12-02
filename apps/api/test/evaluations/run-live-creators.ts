/** Exercise a synthetic creator through the running Core, SDK and Luma worker. */
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";

import type { CreatorDomain, CreatorItem } from "src/live-creators/live-creators.schema";

type Fixture = {
  baseUrl: string;
  tenantOrigin: string;
  disposableTenant: boolean;
  actorUserId: string;
  cookieEnv: string;
  domain: CreatorDomain;
  language: string;
  instructions: string[];
};
type Snapshot = {
  sessionId: string;
  revision: number;
  status: "idle" | "generating" | "failed";
  items: CreatorItem[];
};
type EventPage = {
  events: { sequence: number; type: string; itemId?: string }[];
  nextSequence: number;
};
type Review = {
  previewToken: string;
  issues: string[];
  impact: Record<string, unknown>;
  deletions: string[];
  verifierIds: string[];
};

async function run() {
  const { values } = parseArgs({
    options: { config: { type: "string" }, out: { type: "string" }, apply: { type: "boolean" } },
  });
  if (!values.config || !values.out)
    throw new Error("Provide --config and --out for an isolated creator experiment.");
  const fixture: Fixture = JSON.parse(await readFile(values.config, "utf8"));
  const api = new URL(fixture.baseUrl);
  const cookie = process.env[fixture.cookieEnv];
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(api.hostname) ||
    fixture.disposableTenant !== true ||
    !cookie ||
    !fixture.actorUserId ||
    !fixture.instructions?.length ||
    !["automations", "competencies"].includes(fixture.domain)
  ) {
    throw new Error(
      "Expected a loopback disposable fixture, domain, instructions and authenticated actor.",
    );
  }
  async function request<Result>(path: string, body?: object) {
    const response = await fetch(fixture.baseUrl.replace(/\/$/, "") + path, {
      method: body ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(60000),
      headers: {
        Cookie: cookie as string,
        Origin: fixture.tenantOrigin,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw new Error(`${path} returned HTTP ${response.status}`);
    const envelope = (await response.json()) as { data: Result };
    return envelope.data;
  }
  if ((await request<{ id: string }>("/auth/current-user")).id !== fixture.actorUserId)
    throw new Error("Fixture actor mismatch.");
  const sessions = `/live-creators/${fixture.domain}/sessions`;
  let snapshot = await request<Snapshot>(sessions, {
    commandId: randomUUID(),
    language: fixture.language,
    brief: fixture.instructions[0],
  });
  const path = sessions + "/" + snapshot.sessionId;
  const turns: Array<{
    instruction: string;
    before: number;
    revision: number;
    status: Snapshot["status"];
    items: CreatorItem[];
    events: EventPage["events"];
    issues: string[];
  }> = [];
  let sequence = 0;
  let review: Review | undefined;
  const evidence = {
    domain: fixture.domain,
    sessionId: snapshot.sessionId,
    turns,
    application: undefined as unknown,
    error: undefined as string | undefined,
  };
  try {
    for (const instruction of fixture.instructions) {
      const before = snapshot.revision;
      snapshot = await request<Snapshot>(path + "/commands", {
        commandId: randomUUID(),
        type: "generate",
        text: instruction,
        expectedRevision: before,
      });
      const acknowledgedRevision = snapshot.revision;
      const deadline = Date.now() + 600000;
      const events: EventPage["events"] = [];
      do {
        const page = await request<EventPage>(path + "/events?afterSequence=" + sequence);
        for (const event of page.events) {
          if (event.sequence !== sequence + 1) throw new Error("Creator event sequence has a gap.");
          sequence = event.sequence;
          events.push({ sequence, type: event.type, itemId: event.itemId });
        }
        snapshot = await request<Snapshot>(path);
        if (
          snapshot.status !== "generating" &&
          snapshot.revision >= acknowledgedRevision &&
          events.some((event) => event.type === "turn.completed" || event.type === "turn.failed")
        )
          break;
        if (Date.now() > deadline) throw new Error("Generation did not finish within ten minutes.");
        await delay(400);
      } while (true);
      const turn = {
        instruction,
        before,
        revision: snapshot.revision,
        status: snapshot.status,
        items: snapshot.items,
        events,
        issues: [] as string[],
      };
      turns.push(turn);
      if (snapshot.status !== "idle" || !events.some((event) => event.type === "item.upserted"))
        throw new Error("Turn produced no completed item update.");
      review = await request<Review>(path + "/preview", { expectedRevision: snapshot.revision });
      turn.issues = review.issues;
    }
    if (!review || review.issues.length)
      throw new Error("The final draft failed native simulation.");
    if (values.apply) {
      if (
        review.deletions.length ||
        review.verifierIds.length ||
        (Array.isArray(review.impact.sharedTemplates) && review.impact.sharedTemplates.length)
      )
        throw new Error("Review sensitive operations manually in the editor.");
      const body = {
        applicationId: randomUUID(),
        expectedRevision: snapshot.revision,
        previewToken: review.previewToken,
        confirmedDeletionIds: [],
        confirmedVerifierIds: [],
      };
      const saved = await request<{ applicationId: string; targetId?: string; status: string }>(
        path + "/apply",
        body,
      );
      const replay = await request<typeof saved>(path + "/apply", body);
      if (
        saved.applicationId !== body.applicationId ||
        saved.status !== "applied" ||
        replay.applicationId !== saved.applicationId ||
        replay.targetId !== saved.targetId
      )
        throw new Error("Apply receipt replay mismatch.");
      evidence.application = saved;
    }
  } catch (error) {
    evidence.error = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    await writeFile(values.out, JSON.stringify(evidence, null, 2), { mode: 0o600 });
  }
}
void run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
