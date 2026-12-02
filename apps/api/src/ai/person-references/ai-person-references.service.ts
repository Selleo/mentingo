import { randomInt } from "node:crypto";

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { PERMISSIONS, type PermissionKey } from "@repo/shared";
import { and, asc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { CompetenciesClientService } from "src/competencies/competencies-client.service";
import { DB } from "src/storage/db/db.providers";
import { aiPersonReferenceScopes as scopes, users } from "src/storage/schema";

import type { PersonSurface, PersonReferenceActor as Actor } from "./ai-person-references.schema";

function contactDescription(actor: Actor, surface: PersonSurface) {
  return actor.permissions.includes(PERMISSIONS.USER_MANAGE) || surface === "automations"
    ? users.email
    : sql<string>`right(${users.id}::text,8)`;
}

export const personTokenPattern = /@person_[\p{L}\p{N}_]*/gu;
export function personTokens(text: string) {
  return [...new Set(text.match(personTokenPattern) ?? [])];
}
const invalid = () => new BadRequestException("aiPerson.referenceUnavailable");
const displayName = sql<string>`trim(concat_ws(' ', ${users.firstName}, ${users.lastName}))`;
function whereScope(actor: Actor, surface: PersonSurface, scopeId: string) {
  return and(
    eq(scopes.tenantId, actor.tenantId),
    eq(scopes.ownerId, actor.userId),
    eq(scopes.surface, surface),
    eq(scopes.scopeId, scopeId),
  );
}
@Injectable()
export class AiPersonReferencesService {
  constructor(
    @Inject(DB) private readonly db: DatabasePg,
    private readonly competenciesClientService: CompetenciesClientService,
  ) {}

  private async eligibility(actor: Actor, surface: PersonSurface) {
    const has = (permission: PermissionKey) => actor.permissions.includes(permission);
    const automations = has(PERMISSIONS.AUTOMATION_MANAGE);
    const competencies = has(PERMISSIONS.COMPETENCIES_MANAGE) && has(PERMISSIONS.COMPETENCIES_USE);
    const useCompetencies =
      competencies &&
      (surface === "competencies" ||
        (surface === "assistant" && !automations && !has(PERMISSIONS.USER_MANAGE)));
    const enabled =
      useCompetencies &&
      (await this.competenciesClientService
        .requestWithClient((client) => client.configuration())
        .then((config) => config.capabilities.competencies.enabled)
        .catch(() => false));
    const allowed = {
      assistant: has(PERMISSIONS.USER_READ_SELF) || has(PERMISSIONS.AI_USE),
      courses: has(PERMISSIONS.COURSE_AI_GENERATION),
      automations,
      competencies: enabled,
    };
    if (!allowed[surface]) throw new ForbiddenException("auth.error.missingPermission");
    const directory =
      has(PERMISSIONS.USER_MANAGE) ||
      surface === "competencies" ||
      surface === "automations" ||
      (surface === "assistant" && (enabled || automations));
    return and(
      eq(users.tenantId, actor.tenantId),
      eq(users.archived, false),
      isNull(users.deletedAt),
      directory ? undefined : eq(users.id, actor.userId),
      surface === "automations" ? sql`trim(${users.email}) <> ''` : undefined,
    );
  }

  async search(actor: Actor, surface: PersonSurface, query: string) {
    const eligible = await this.eligibility(actor, surface);
    const term = query.trim();
    if (!term) return [];
    const pattern = "%" + term.replace(/[\\%_]/g, "\\$&") + "%";
    const emailAllowed =
      actor.permissions.includes(PERMISSIONS.USER_MANAGE) || surface === "automations";
    const rows = await this.db
      .select({ id: users.id, displayName, description: contactDescription(actor, surface) })
      .from(users)
      .where(
        and(
          eligible,
          or(
            sql`${displayName} ILIKE ${pattern}`,
            emailAllowed ? ilike(users.email, pattern) : undefined,
          ),
        ),
      )
      .orderBy(asc(displayName), asc(users.id))
      .limit(20);
    return rows.map(({ id, displayName: name, description }) => ({
      id,
      displayName: name,
      ...(description ? { description } : { description: id.slice(-8) }),
    }));
  }

  private async scope(actor: Actor, surface: PersonSurface, scopeId: string) {
    const [scope] = await this.db
      .select()
      .from(scopes)
      .where(whereScope(actor, surface, scopeId))
      .limit(1);
    return scope;
  }
  /** For historical comparison only. Never use these bindings to authorize a tool or a write. */
  async storedReferences(actor: Actor, surface: PersonSurface, scopeId: string) {
    const scope = await this.scope(actor, surface, scopeId);
    return new Map(Object.entries(scope?.bindings ?? {}).map(([ref, id]) => [id, ref]));
  }

  private async merge(
    actor: Actor,
    surface: PersonSurface,
    scopeId: string,
    entries: Record<string, string>,
    choose?: string,
  ) {
    return this.db.transaction(async (transaction) => {
      const owned = whereScope(actor, surface, scopeId);
      await transaction
        .insert(scopes)
        .values({ tenantId: actor.tenantId, ownerId: actor.userId, surface, scopeId })
        .onConflictDoNothing();
      const [scope] = await transaction.select().from(scopes).where(owned).for("update");
      if (!scope || (scope.destination && scope.destination !== scopeId)) throw invalid();
      const bindings = { ...scope.bindings };
      for (const [ref, id] of Object.entries(entries)) {
        if (bindings[ref] && bindings[ref] !== id) throw invalid();
        bindings[ref] = id;
      }
      let selected = Object.keys(bindings).find((ref) => bindings[ref] === choose);
      if (choose && !selected) {
        do {
          selected = "@person_" + randomInt(1, 2 ** 47);
        } while (bindings[selected]);
        bindings[selected] = choose;
      }
      if (Object.keys(bindings).length > 300) throw invalid();
      await transaction.update(scopes).set({ bindings }).where(owned);
      return selected;
    });
  }
  async bind(actor: Actor, surface: PersonSurface, scopeId: string, userId: string) {
    const [person] = await this.db
      .select({ id: users.id, displayName, description: contactDescription(actor, surface) })
      .from(users)
      .where(and(await this.eligibility(actor, surface), eq(users.id, userId)));
    if (!person) throw invalid();
    const ref = await this.merge(actor, surface, scopeId, {}, userId);
    if (!ref) throw invalid();
    return { ref, displayName: person.displayName, description: person.description };
  }

  async list(actor: Actor, surface: PersonSurface, scopeId: string) {
    const eligible = await this.eligibility(actor, surface);
    const scope = await this.scope(actor, surface, scopeId);
    const entries = Object.entries(scope?.bindings ?? {});
    if (!entries.length) return [];
    const rows = await this.db
      .select({ id: users.id, displayName, description: contactDescription(actor, surface) })
      .from(users)
      .where(
        and(
          eligible,
          inArray(
            users.id,
            entries.map(([, id]) => id),
          ),
        ),
      );
    const people = new Map(rows.map((row) => [row.id, row]));
    return entries.flatMap(([ref, id]) => {
      const person = people.get(id);
      return person
        ? [{ ref, displayName: person.displayName, description: person.description }]
        : [];
    });
  }

  async resolve(actor: Actor, surface: PersonSurface, scopeId: string, ref: string) {
    if (!/^@person_[1-9]\d*$/.test(ref)) throw invalid();
    const scope = await this.scope(actor, surface, scopeId);
    const userId = scope?.bindings[ref];
    if (!userId) throw invalid();
    const [row] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(await this.eligibility(actor, surface), eq(users.id, userId)));
    if (!row) throw invalid();
    return row.id;
  }
  async validateText(actor: Actor, surface: PersonSurface, scopeId: string, text: string) {
    const refs = personTokens(text);
    if (!refs.length) return;
    const valid = new Set((await this.list(actor, surface, scopeId)).map((row) => row.ref));
    if (refs.some((ref) => !valid.has(ref))) throw invalid();
  }
  /** A provisional composer may attach only to its first owning session, including retries. */
  async adopt(actor: Actor, surface: PersonSurface, sessionId: string, personScopeId?: string) {
    await this.db.transaction(async (transaction) => {
      const target = whereScope(actor, surface, sessionId);
      await transaction
        .insert(scopes)
        .values({
          tenantId: actor.tenantId,
          ownerId: actor.userId,
          surface,
          scopeId: sessionId,
          destination: sessionId,
        })
        .onConflictDoNothing();
      const [current] = await transaction.select().from(scopes).where(target).for("update");
      if (!current || (current.destination && current.destination !== sessionId)) throw invalid();
      let bindings = current.bindings;
      if (personScopeId && personScopeId !== sessionId) {
        const source = whereScope(actor, surface, personScopeId);
        const [pending] = await transaction.select().from(scopes).where(source).for("update");
        if (pending) {
          if (pending.destination && pending.destination !== sessionId)
            throw new ConflictException("aiPerson.referenceUnavailable");
          for (const [ref, id] of Object.entries(pending.bindings))
            if (bindings[ref] && bindings[ref] !== id) throw invalid();
          bindings = { ...bindings, ...pending.bindings };
          await transaction.update(scopes).set({ destination: sessionId }).where(source);
        }
      }
      if (Object.keys(bindings).length > 300) throw invalid();
      await transaction.update(scopes).set({ destination: sessionId, bindings }).where(target);
    });
  }
  /** Call only with bounded history loaded from an owned, authorized handoff card. */
  async inherit(
    actor: Actor,
    surface: PersonSurface,
    sessionId: string,
    threadId: string,
    text: string,
  ) {
    const entries: Record<string, string> = {};
    const mentioned = new Set(personTokens(text));
    if (!mentioned.size) return;
    const available = await this.list(actor, "assistant", threadId);
    if (!available.some(({ ref }) => mentioned.has(ref))) return;
    const stored = await this.scope(actor, "assistant", threadId);
    const allowed = new Set(available.map(({ ref }) => ref));
    for (const [ref, id] of Object.entries(stored?.bindings ?? {}))
      if (mentioned.has(ref) && allowed.has(ref)) entries[ref] = id;
    const people = [...new Set(Object.values(entries))];
    if (!people.length) return;
    const eligible = await this.eligibility(actor, surface);
    const permitted = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eligible, inArray(users.id, people)));
    const permittedIds = new Set(permitted.map(({ id }) => id));
    const inherited = Object.fromEntries(
      Object.entries(entries).filter(([, id]) => permittedIds.has(id)),
    );
    if (Object.keys(inherited).length) await this.merge(actor, surface, sessionId, inherited);
  }
}
