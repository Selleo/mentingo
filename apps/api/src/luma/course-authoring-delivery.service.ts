import { randomUUID } from "node:crypto";

import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";

import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { CourseAuthoringContextBridgeService } from "./course-authoring-context-bridge.service";
import { CourseAuthoringDeliveryRepository } from "./course-authoring-delivery.repository";
import { CourseAuthoringDraftLifecycleService } from "./course-authoring-draft-lifecycle.service";
import { LumaService } from "./luma.service";

import type { Connection, Subscriber } from "./course-authoring-delivery.types";
import type { DeliveryFrame } from "@mentingo/luma-sdk";

@Injectable()
export class CourseAuthoringDeliveryService implements OnModuleDestroy {
  private readonly logger = new Logger(CourseAuthoringDeliveryService.name);
  private readonly owner = randomUUID();
  private readonly connections = new Map<string, Connection>();
  private readonly retries = new Map<string, { attempt: number; after: number }>();
  private updating = false;
  private closed = false;
  constructor(
    private readonly tenants: TenantDbRunnerService,
    private readonly luma: LumaService,
    private readonly leases: CourseAuthoringDeliveryRepository,
    private readonly context: CourseAuthoringContextBridgeService,
    private readonly drafts: CourseAuthoringDraftLifecycleService,
  ) {}

  onModuleDestroy() {
    this.closed = true;
    for (const connection of this.connections.values()) connection.controller.abort();
    this.connections.clear();
  }

  @Cron(CronExpression.EVERY_10_SECONDS)
  async reconcile() {
    if (this.updating || this.closed) return;
    this.updating = true;
    try {
      const groups = new Map<string, Subscriber[]>();
      const healthy = new Set<string>();
      for (const connection of this.connections.values()) {
        if (Date.now() - connection.heartbeat < 10000) {
          for (const sub of connection.members) healthy.add(sub.member.bindingId);
        }
      }
      await this.tenants.runForEachTenant(async () => {
        try {
          const sub = await this.luma.subscriber();
          if (
            !sub ||
            !(await this.leases.renew(sub, this.owner, healthy.has(sub.member.bindingId)))
          )
            return;
          const members = groups.get(sub.group) ?? [];
          members.push(sub);
          groups.set(sub.group, members);
        } catch {
          this.logger.warn("Authoring enrollment unavailable. Recovery scans remain enabled.");
        }
      });
      if (this.closed) return;
      const desired = new Map<string, Subscriber[]>();
      for (const [group, members] of groups) {
        members.sort((left, right) => left.tenantId.localeCompare(right.tenantId));
        for (let start = 0; start < members.length; start += 100) {
          const shard = members.slice(start, start + 100);
          desired.set(group + "-" + shard.map((sub) => sub.member.bindingId).join(","), shard);
        }
      }
      for (const [id, connection] of this.connections) {
        if (!desired.has(id)) {
          connection.controller.abort();
          this.connections.delete(id);
        }
      }
      for (const id of this.retries.keys()) if (!desired.has(id)) this.retries.delete(id);
      for (const [id, members] of desired) {
        if (this.connections.has(id) || (this.retries.get(id)?.after ?? 0) > Date.now()) continue;
        const connection = { controller: new AbortController(), heartbeat: 0, members };
        this.connections.set(id, connection);
        void this.listen(id, connection);
      }
    } finally {
      this.updating = false;
    }
  }

  private async listen(id: string, connection: Connection) {
    const { members, controller } = connection;
    const byBinding = new Map(members.map((sub) => [sub.member.bindingId, sub]));
    try {
      await members[0].delivery.subscribe({
        members: members.map((sub) => sub.member),
        signal: controller.signal,
        onHeartbeat: () => {
          connection.heartbeat = Date.now();
          this.retries.delete(id);
        },
        onDelivery: async (frame) => {
          const sub = byBinding.get(frame.bindingId);
          if (!sub || controller.signal.aborted) return;
          try {
            await this.tenants.runWithTenant(sub.tenantId, async () => {
              if ((await this.replay(sub, frame)) && !controller.signal.aborted) {
                await sub.delivery.acknowledge(sub.member, frame);
              }
            });
          } catch {
            this.logger.warn("Authoring handoff failed. The lease will expire for replay.");
          }
        },
      });
    } catch {
      if (!controller.signal.aborted) {
        const attempt = Math.min(6, (this.retries.get(id)?.attempt ?? 0) + 1);
        this.retries.set(id, { attempt, after: Date.now() + Math.random() * 1000 * 2 ** attempt });
        this.logger.warn("Authoring feed interrupted. Retrying with backoff.");
      }
    } finally {
      if (this.connections.get(id) === connection) this.connections.delete(id);
    }
  }

  private async replay(sub: Subscriber, frame: DeliveryFrame) {
    const { sessionId, bindingId, sequence } = frame;
    if (await this.context.replayDelivery(sub.tenantId, sessionId, bindingId, sequence))
      return true;
    return this.drafts.replayDelivery(sub.tenantId, sessionId, bindingId, sequence);
  }
}
