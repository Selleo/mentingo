import { randomUUID } from "node:crypto";
import { setImmediate as flushSigning } from "node:timers/promises";

import { DeliveryError } from "@mentingo/luma-sdk";
import { FormatRegistry } from "@sinclair/typebox";
import { validate } from "uuid";

import { CourseAuthoringContextBridgeService } from "./course-authoring-context-bridge.service";
import { CourseAuthoringDeliveryService } from "./course-authoring-delivery.service";

import type { DeliveryStream } from "@mentingo/luma-sdk";

describe("Course authoring background delivery", () => {
  beforeAll(() => FormatRegistry.Set("uuid", validate));
  function setup(count = 2) {
    const streams: DeliveryStream[] = [];
    const acknowledge = jest.fn();
    const delivery = {
      subscribe: jest.fn((options: DeliveryStream) => {
        streams.push(options);
        return new Promise<void>((resolve) =>
          options.signal.addEventListener("abort", () => resolve()),
        );
      }),
      acknowledge,
    };
    const members = Array.from({ length: count }, () => ({
      tenantId: randomUUID(),
      id: randomUUID(),
      group: "shared",
      bindingId: randomUUID(),
      authorize: jest.fn(async function (this: { bindingId: string }, action: string) {
        return { bindingId: this.bindingId, proof: action + "-" + randomUUID() };
      }),
      delivery,
    }));
    let active = members[0];
    const runner = {
      runForEachTenant: async (callback: () => Promise<void>) => {
        for (const entry of members) {
          active = entry;
          await callback();
        }
      },
      runWithTenant: jest.fn((_tenantId, callback) => callback()),
    };
    const leases = { renew: jest.fn().mockResolvedValue(true) };
    const context = { replayDelivery: jest.fn().mockResolvedValue(true) };
    const draft = { replayDelivery: jest.fn().mockResolvedValue(false) };
    const service = new CourseAuthoringDeliveryService(
      runner as never,
      { subscriber: async () => active } as never,
      leases as never,
      context as never,
      draft as never,
    );
    return { streams, members, service, context, draft, acknowledge, runner, leases };
  }
  it("routes by proven membership and acknowledges only after handoff", async () => {
    const { streams, members, service, context, draft, acknowledge, runner } = setup();
    await service.reconcile();
    await service.reconcile();
    expect(streams).toHaveLength(1);
    const target = members[1];
    const frame = {
      bindingId: target.bindingId,
      version: 1 as const,
      eventId: randomUUID(),
      lease: randomUUID(),
      generation: randomUUID(),
      sessionId: randomUUID(),
      sequence: 205,
      type: "context.requested" as const,
    };
    await streams[0].onDelivery({ ...frame, bindingId: randomUUID() });
    expect(runner.runWithTenant).not.toHaveBeenCalled();
    context.replayDelivery
      .mockRejectedValueOnce(new Error("lost commit"))
      .mockResolvedValueOnce(false);
    await streams[0].onDelivery(frame);
    await streams[0].onDelivery(frame);
    expect(acknowledge).not.toHaveBeenCalled();
    expect(draft.replayDelivery).toHaveBeenCalledTimes(1);
    await streams[0].onDelivery(frame);
    expect(runner.runWithTenant).toHaveBeenCalledWith(target.tenantId, expect.any(Function));
    expect(target.authorize).toHaveBeenLastCalledWith("ack", [
      frame.eventId,
      frame.lease,
      frame.generation,
    ]);
    expect(acknowledge).toHaveBeenCalledWith(
      { bindingId: target.bindingId, proof: expect.stringMatching(/^ack-/) },
      frame,
    );
    expect(streams[0].members.find((entry) => entry.bindingId === target.bindingId)?.proof).toMatch(
      /^stream-/,
    );
    service.onModuleDestroy();
    expect(streams[0].signal.aborted).toBe(true);
  });
  it("returns sessions to recovery after a missed heartbeat and resumes on a fresh one", async () => {
    const { service, leases, members, streams } = setup(1);
    jest.useFakeTimers();
    try {
      await service.reconcile();
      await flushSigning();
      expect(leases.renew).toHaveBeenLastCalledWith(members[0], expect.any(String), false);
      streams[0].onHeartbeat();
      await service.reconcile();
      expect(leases.renew).toHaveBeenLastCalledWith(members[0], expect.any(String), true);

      jest.advanceTimersByTime(10_001);
      await service.reconcile();
      expect(leases.renew).toHaveBeenLastCalledWith(members[0], expect.any(String), false);

      streams[0].onHeartbeat();
      await service.reconcile();
      expect(leases.renew).toHaveBeenLastCalledWith(members[0], expect.any(String), true);
      expect(streams).toHaveLength(1);
    } finally {
      service.onModuleDestroy();
      jest.useRealTimers();
    }
  });
  it("shards at 100 and closes streams after losing replica leases", async () => {
    const { service, leases, streams } = setup(101);
    await service.reconcile();
    await flushSigning();
    expect(streams.map((stream) => stream.members.length)).toEqual([100, 1]);
    leases.renew.mockResolvedValue(false);
    await service.reconcile();
    expect(streams.every((stream) => stream.signal.aborted)).toBe(true);
    service.onModuleDestroy();
  });
  it("keeps a healthy tenant running when a shared batch loses authorization", async () => {
    const { service, members, streams } = setup(2);
    members[0].delivery.subscribe.mockRejectedValueOnce(new DeliveryError(403));
    await service.reconcile();
    await flushSigning();
    await service.reconcile();
    await flushSigning();
    expect(streams.map((stream) => stream.members.length)).toEqual([1, 1]);
    expect(members[0].authorize).toHaveBeenCalledTimes(2);
    service.onModuleDestroy();
  });

  it("clears stream health when credentials change under an existing subscription", async () => {
    const { service, members, leases, streams } = setup(1);
    await service.reconcile();
    await flushSigning();
    streams[0].onHeartbeat();
    members[0] = { ...members[0], group: "rotated" };
    await service.reconcile();
    await flushSigning();
    expect(leases.renew).toHaveBeenLastCalledWith(members[0], expect.any(String), false);
    expect(streams[0].signal.aborted).toBe(true);
    expect(streams).toHaveLength(2);
    service.onModuleDestroy();
  });

  it("does not reconnect after shutdown while awaiting signatures", async () => {
    const { service, members, streams } = setup(1);
    let release: () => void = jest.fn();
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    members[0].authorize.mockImplementationOnce(async () => {
      await pending;
      return { bindingId: members[0].bindingId, proof: "unused" };
    });
    await service.reconcile();
    service.onModuleDestroy();
    release();
    await flushSigning();
    expect(streams).toHaveLength(0);
  });

  it("drains three contiguous pages and skips already persisted duplicate deliveries", async () => {
    const tenantId = randomUUID(),
      sessionId = randomUUID(),
      bindingId = randomUUID();
    let cursorSequence = 0;
    const repository = {
      forDelivery: async () => ({ tenantId, sessionId, cursorSequence }),
      pending: async () => [],
      persistPage: jest.fn(async (_binding, from, through) => {
        expect(from).toBe(cursorSequence);
        cursorSequence = through;
      }),
    };
    const getEvents = jest.fn(async ({ afterSequence }) => {
      const nextSequence = Math.min(205, afterSequence + 100);
      return {
        nextSequence,
        hasMore: nextSequence < 205,
        events: Array.from({ length: nextSequence - afterSequence }, (_, index) => ({
          schemaVersion: 1,
          sessionId,
          eventId: randomUUID(),
          sequence: afterSequence + index + 1,
          occurredAt: new Date().toISOString(),
          type: "assistant.progress",
          payload: {},
        })),
      };
    });
    const service = new CourseAuthoringContextBridgeService(
      repository as never,
      { getLumaClient: async () => ({ authoring: { getEvents } }) } as never,
      {} as never,
      {} as never,
    );
    expect(await service.replayDelivery(tenantId, sessionId, bindingId, 205)).toBe(true);
    expect(await service.replayDelivery(tenantId, sessionId, bindingId, 100)).toBe(true);
    expect(getEvents).toHaveBeenCalledTimes(3);
    expect(cursorSequence).toBe(205);
  });
});
