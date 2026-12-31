import { randomUUID } from "node:crypto";

import { DeliveryError } from "@mentingo/luma-sdk";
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
  // Bisect rejected batches so revoking one installation does not stall the other tenants.
  private readonly splitUntil = new Map<string, number>();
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
      const healthy = new Map<string, string>();
      for (const connection of this.connections.values()) {
        if (Date.now() - connection.heartbeat < 10000) {
          for (const sub of connection.members) healthy.set(sub.bindingId, sub.group);
        }
      }
      await this.tenants.runForEachTenant(async () => {
        try {
          const sub = await this.luma.subscriber();
          if (
            !sub ||
            !(await this.leases.renew(sub, this.owner, healthy.get(sub.bindingId) === sub.group))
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
      for (const [id, until] of this.splitUntil)
        if (until <= Date.now()) this.splitUntil.delete(id);
      const schedule = (group: string, members: Subscriber[]) => {
        const id = group + "-" + members.map((sub) => sub.bindingId).join(",");
        if (members.length > 1 && this.splitUntil.has(id)) {
          const middle = Math.floor(members.length / 2);
          schedule(group, members.slice(0, middle));
          schedule(group, members.slice(middle));
          return;
        }
        desired.set(id, members);
      };
      for (const [group, members] of groups) {
        members.sort((left, right) => left.tenantId.localeCompare(right.tenantId));
        for (let start = 0; start < members.length; start += 100) {
          const shard = members.slice(start, start + 100);
          schedule(group, shard);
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
    const byBinding = new Map(members.map((sub) => [sub.bindingId, sub]));
    try {
      const signed = await Promise.all(members.map((sub) => sub.authorize("stream")));
      if (controller.signal.aborted) return;
      await members[0].delivery.subscribe({
        members: signed,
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
                const proof = await sub.authorize("ack", [
                  frame.eventId,
                  frame.lease,
                  frame.generation,
                ]);
                if (!controller.signal.aborted) await sub.delivery.acknowledge(proof, frame);
              }
            });
          } catch {
            this.logger.warn("Authoring handoff failed. The lease will expire for replay.");
          }
        },
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        if (members.length > 1 && error instanceof DeliveryError && error.status === 403) {
          this.splitUntil.set(id, Date.now() + 5 * 60_000);
        }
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
