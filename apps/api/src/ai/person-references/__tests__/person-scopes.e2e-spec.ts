import { randomUUID } from "node:crypto";

import { BadRequestException, ConflictException } from "@nestjs/common";
import { PERMISSIONS } from "@repo/shared";
import { eq } from "drizzle-orm";

import { tenants, users } from "src/storage/schema";

import { createUserFactory } from "../../../../test/factory/user.factory";
import { setupTestDatabase } from "../../../../test/test-database";
import { AiPersonReferencesService } from "../ai-person-references.service";

describe("session-scoped person selections in PostgreSQL", () => {
  let connection: Awaited<ReturnType<typeof setupTestDatabase>>;
  beforeAll(async () => {
    connection = await setupTestDatabase();
  });
  afterAll(async () => {
    await Promise.all([connection.sql.end(), connection.sqlAdmin.end()]);
  });

  it("isolates tenants and sessions, reuses selections on retries, transfers only authorized history and rechecks eligibility", async () => {
    const service = new AiPersonReferencesService(connection.db, {} as never);
    const factory = createUserFactory(connection.db);
    const tenantId = randomUUID(),
      otherTenantId = randomUUID();
    await connection.db.insert(tenants).values(
      [tenantId, otherTenantId].map((id) => ({
        id,
        name: "Person references",
        host: "https://" + id + ".example.test",
      })),
    );
    const [author, first, second, outsider] = await Promise.all([
      factory.create({ tenantId, firstName: "Author" }),
      factory.create({
        tenantId,
        firstName: "Duplicate",
        lastName: "Candidate",
        email: randomUUID() + "@example.test",
      }),
      factory.create({
        tenantId,
        firstName: "Duplicate",
        lastName: "Candidate",
        email: randomUUID() + "@example.test",
      }),
      factory.create({
        tenantId: otherTenantId,
        firstName: "Duplicate",
        lastName: "Candidate",
        email: randomUUID() + "@example.test",
      }),
    ]);
    const actor = {
      tenantId,
      userId: author.id,
      permissions: [
        PERMISSIONS.USER_READ_SELF,
        PERMISSIONS.AUTOMATION_MANAGE,
        PERMISSIONS.USER_MANAGE,
      ],
    };
    const rows = await service.search(actor, "automations", "Duplicate Candidate");
    expect(rows.map((row) => row.id).sort()).toEqual([first.id, second.id].sort());
    expect(new Set(rows.map((row) => row.description)).size).toBe(2);
    const thread = randomUUID(),
      provisional = randomUUID(),
      target = randomUUID();
    const [selected, unused] = await Promise.all([
      service.bind(actor, "assistant", provisional, first.id),
      service.bind(actor, "assistant", provisional, second.id),
    ]);
    await expect(service.bind(actor, "assistant", provisional, first.id)).resolves.toEqual(
      selected,
    );
    await expect(service.bind(actor, "assistant", provisional, outsider.id)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await service.adopt(actor, "assistant", thread, provisional);
    await service.adopt(actor, "assistant", thread, provisional);
    await expect(
      service.adopt(actor, "assistant", randomUUID(), provisional),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(service.resolve(actor, "assistant", thread, selected.ref)).resolves.toBe(first.id);
    await expect(
      service.resolve({ ...actor, userId: second.id }, "assistant", thread, selected.ref),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.validateText(actor, "automations", target, selected.ref),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.adopt(actor, "automations", target);
    const automationOnlyDirectory = {
      ...actor,
      permissions: [
        PERMISSIONS.USER_READ_SELF,
        PERMISSIONS.AUTOMATION_MANAGE,
        PERMISSIONS.COURSE_AI_GENERATION,
      ],
    };
    const courseSession = randomUUID();
    await service.inherit(automationOnlyDirectory, "courses", courseSession, thread, selected.ref);
    await expect(
      service.validateText(automationOnlyDirectory, "courses", courseSession, selected.ref),
    ).rejects.toBeInstanceOf(BadRequestException);
    await service.inherit(actor, "automations", target, thread, "Contact " + selected.ref);
    await expect(
      service.validateText(actor, "automations", target, selected.ref),
    ).resolves.toBeUndefined();
    await expect(service.resolve(actor, "automations", target, unused.ref)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.resolve(
        { ...actor, permissions: [PERMISSIONS.USER_READ_SELF] },
        "assistant",
        thread,
        selected.ref,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await connection.db.update(users).set({ archived: true }).where(eq(users.id, first.id));
    await expect(
      service.resolve(actor, "automations", target, selected.ref),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list(actor, "automations", target)).resolves.toEqual([]);
  });
});
