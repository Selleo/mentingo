/** Best-effort session stream when neither the browser nor shared delivery covers a request. */
import { Injectable, Logger } from "@nestjs/common";

import { dbAls } from "src/storage/db/db-als.store";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { CourseAuthoringContextBridgeService } from "./course-authoring-context-bridge.service";
import { CourseAuthoringDeliveryRepository } from "./course-authoring-delivery.repository";
import { LumaService } from "./luma.service";

import type {
  CourseAuthoringPendingWatch,
  CourseAuthoringSubscription,
  CourseAuthoringWatch,
} from "./course-authoring.types";
import type { OnModuleDestroy } from "@nestjs/common";

@Injectable()
export class CourseAuthoringBackgroundService implements OnModuleDestroy {
  private readonly logger = new Logger(CourseAuthoringBackgroundService.name);
  private readonly pending = new Map<string, CourseAuthoringPendingWatch>();
  private readonly live = new Map<string, AbortSignal>();
  private static readonly MAX_WATCHES = 24;
  private static readonly PER_TENANT = 8;
  private static readonly MAX_DURATION_MS = 20 * 60_000;
  private static readonly IDLE_MS = 180_000;

  constructor(
    private readonly luma: LumaService,
    private readonly bridge: CourseAuthoringContextBridgeService,
    private readonly tenants: TenantDbRunnerService,
    private readonly delivery: CourseAuthoringDeliveryRepository,
  ) {}

  private key(binding: Pick<CourseAuthoringWatch, "tenantId" | "courseId" | "sessionId">) {
    return [binding.tenantId, binding.courseId, binding.sessionId].join(":");
  }

  /** A browser already consumes these events. Resume if the last socket leaves mid-request. */
  attach(subscription: CourseAuthoringSubscription) {
    const key = this.key(subscription);
    const signal = subscription.abort.signal;
    if (signal.aborted || this.live.get(key) === signal) return;
    this.live.set(key, signal);
    const current = this.pending.get(key);
    if (current?.stream) {
      current.stream.abort();
      current.stream = undefined;
    }
    signal.addEventListener(
      "abort",
      () => {
        if (this.live.get(key) !== signal) return;
        this.live.delete(key);
        const watch = this.pending.get(key);
        if (watch) this.start(key, watch);
      },
      { once: true },
    );
  }

  /** Never hold the HTTP transaction, fail an accepted command, or wait for a free slot. */
  follow(input: CourseAuthoringWatch) {
    const key = this.key(input);
    const previous = this.pending.get(key);
    if (previous) this.release(key, previous);
    if (this.pending.size >= CourseAuthoringBackgroundService.MAX_WATCHES) return;
    const tenantCount = [...this.pending.values()].filter(
      (watch) => watch.tenantId === input.tenantId,
    ).length;
    if (tenantCount >= CourseAuthoringBackgroundService.PER_TENANT) return;
    dbAls.exit(() => {
      const watch: CourseAuthoringPendingWatch = {
        ...input,
        expiry: setTimeout(
          () => this.release(key, watch),
          CourseAuthoringBackgroundService.MAX_DURATION_MS,
        ).unref(),
      };
      this.pending.set(key, watch);
      if (!this.live.has(key)) this.start(key, watch);
    });
  }

  /** Retire the pending watch after the socket has successfully dispatched its matching job. */
  dispatched(subscription: CourseAuthoringSubscription, requestId: unknown) {
    const key = this.key(subscription);
    const watch = this.pending.get(key);
    if (watch && watch.requestId === requestId) this.release(key, watch);
  }

  private start(key: string, watch: CourseAuthoringPendingWatch) {
    const stream = new AbortController();
    watch.stream = stream;
    dbAls.exit(() => {
      void this.consume(key, watch, stream);
    });
  }

  /** Replay only the current request. A gap or a failed handoff belongs to the durable scan. */
  private async consume(key: string, watch: CourseAuthoringPendingWatch, stream: AbortController) {
    const idle = setTimeout(() => stream.abort(), CourseAuthoringBackgroundService.IDLE_MS).unref();
    try {
      await this.tenants.runWithTenant(watch.tenantId, async () => {
        // Check when the last viewer leaves, since delivery may have recovered since follow().
        if (await this.delivery.coversSession(watch.tenantId, watch.sessionId)) return;
        if (stream.signal.aborted) return;
        const client = await this.luma.getLumaClient();
        if (stream.signal.aborted) return;
        await client.authoring.subscribeEvents({
          sessionId: watch.sessionId,
          afterSequence: watch.afterSequence,
          signal: stream.signal,
          onError: () => stream.abort(),
          onEvent: async (event) => {
            if (stream.signal.aborted || event.sequence <= watch.afterSequence) return;
            if (event.sessionId !== watch.sessionId || event.sequence !== watch.afterSequence + 1) {
              stream.abort();
              return;
            }
            idle.refresh();
            const payload = event.payload;
            if (
              payload?.requestId === watch.requestId &&
              payload.sessionId === watch.sessionId &&
              payload.courseId === watch.courseId
            ) {
              if (
                event.type === "autonomous.apply_requested" &&
                payload.actorId === watch.ownerId
              ) {
                await this.bridge.acceptLiveApply(
                  {
                    tenantId: watch.tenantId,
                    courseId: watch.courseId,
                    sessionId: watch.sessionId,
                    ownerId: watch.ownerId,
                  },
                  event,
                );
                this.release(key, watch);
                return;
              }
              if (event.type === "context.requested") {
                await this.bridge.acceptRealtimeEvent(watch.tenantId, event);
              }
            }
            if (!stream.signal.aborted) watch.afterSequence = event.sequence;
          },
        });
      });
    } catch {
      if (!stream.signal.aborted)
        this.logger.warn("Background authoring stream deferred to the durable scanner");
    } finally {
      clearTimeout(idle);
      if (watch.stream === stream) this.release(key, watch);
    }
  }

  private release(key: string, watch: CourseAuthoringPendingWatch) {
    if (this.pending.get(key) !== watch) return;
    this.pending.delete(key);
    clearTimeout(watch.expiry);
    watch.stream?.abort();
  }

  onModuleDestroy() {
    this.live.clear();
    for (const [key, watch] of this.pending) this.release(key, watch);
  }
}
