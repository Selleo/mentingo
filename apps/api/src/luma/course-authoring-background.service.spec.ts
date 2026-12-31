import { Logger } from "@nestjs/common";

import { dbAls } from "src/storage/db/db-als.store";

import { CourseAuthoringBackgroundService } from "./course-authoring-background.service";

import type { CourseAuthoringSubscription } from "./course-authoring.types";
import type { SubscribeAuthoringEventsOptions } from "@mentingo/luma-sdk";

const target = {
  tenantId: "tenant",
  courseId: "course",
  sessionId: "session",
  requestId: "request",
  ownerId: "author",
  afterSequence: 6,
};
const payload = {
  actorId: target.ownerId,
  courseId: target.courseId,
  sessionId: target.sessionId,
  requestId: target.requestId,
};
const apply = {
  sequence: 7,
  sessionId: target.sessionId,
  eventId: "event",
  type: "autonomous.apply_requested",
  occurredAt: "2026-01-01T10:00:00Z",
  payload,
};

function viewer(): CourseAuthoringSubscription {
  return {
    ...target,
    abort: new AbortController(),
    members: new Map(),
    deltaMembers: new Set(),
    cursor: 6,
  };
}

describe(CourseAuthoringBackgroundService.name, () => {
  const streams: SubscribeAuthoringEventsOptions[] = [];
  const acceptLiveApply = jest.fn();
  const acceptRealtimeEvent = jest.fn();
  const coversSession = jest.fn().mockResolvedValue(false);
  const runWithTenant = jest.fn((_tenantId: string, callback: () => Promise<void>) => {
    expect(dbAls.getStore()).toBeUndefined();
    return callback();
  });
  const subscribeEvents = jest.fn((options: SubscribeAuthoringEventsOptions) => {
    streams.push(options);
    return new Promise<void>((resolve) => {
      options.signal?.addEventListener("abort", () => resolve(), { once: true });
    });
  });
  let service: CourseAuthoringBackgroundService;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    service = new CourseAuthoringBackgroundService(
      { getLumaClient: async () => ({ authoring: { subscribeEvents } }) } as never,
      { acceptLiveApply, acceptRealtimeEvent } as never,
      { runWithTenant } as never,
      { coversSession } as never,
    );
  });

  afterEach(() => {
    service.onModuleDestroy();
    streams.length = 0;
    jest.restoreAllMocks();
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  it("uses shared delivery if it becomes healthy before the last viewer leaves", async () => {
    const browser = viewer();
    service.attach(browser);
    service.follow(target);
    expect(coversSession).not.toHaveBeenCalled();
    coversSession.mockResolvedValueOnce(true);
    browser.abort.abort();
    await jest.advanceTimersByTimeAsync(0);
    expect(coversSession).toHaveBeenCalledWith(target.tenantId, target.sessionId);
    expect(subscribeEvents).not.toHaveBeenCalled();
    service.follow({ ...target, requestId: "later" });
    await jest.advanceTimersByTimeAsync(0);
    expect(subscribeEvents).toHaveBeenCalledTimes(1);
  });

  it("does not start a fallback after a viewer reconnects during the check", async () => {
    const browser = viewer();
    service.follow(target);
    service.attach(browser);
    await jest.advanceTimersByTimeAsync(0);
    expect(subscribeEvents).not.toHaveBeenCalled();
  });

  it("uses the authorized queue path, without retaining a caller's database transaction", async () => {
    dbAls.run({ tenantId: target.tenantId, trx: {} as never }, () => service.follow(target));
    await jest.advanceTimersByTimeAsync(0);
    expect(runWithTenant).toHaveBeenCalledWith("tenant", expect.any(Function));
    expect(streams[0]).toMatchObject({ afterSequence: 6, sessionId: target.sessionId });
    const context = { ...apply, type: "context.requested" };
    await streams[0].onEvent(context);
    await streams[0].onEvent(context);
    expect(acceptRealtimeEvent).toHaveBeenCalledTimes(1);
    expect(acceptRealtimeEvent).toHaveBeenCalledWith(target.tenantId, context);
    const next = { ...apply, sequence: 8 };
    await streams[0].onEvent(next);
    await streams[0].onEvent(next);
    expect(acceptLiveApply).toHaveBeenCalledTimes(1);
    expect(acceptLiveApply).toHaveBeenCalledWith(
      {
        tenantId: target.tenantId,
        ownerId: target.ownerId,
        courseId: target.courseId,
        sessionId: target.sessionId,
      },
      next,
    );
    expect(streams[0].signal?.aborted).toBe(true);
  });

  it.each(["requestId", "actorId", "courseId", "sessionId"])(
    "ignores an unrelated %s",
    async (field) => {
      service.follow(target);
      await jest.advanceTimersByTimeAsync(0);
      await streams[0].onEvent({ ...apply, payload: { ...payload, [field]: "other" } });
      expect(acceptLiveApply).not.toHaveBeenCalled();
      await streams[0].onEvent({ ...apply, sequence: 8 });
      expect(acceptLiveApply).toHaveBeenCalledTimes(1);
    },
  );

  it.each([{ sequence: 8 }, { sessionId: "other" }])(
    "leaves unreliable replay to the scanner",
    async (invalid) => {
      service.follow(target);
      await jest.advanceTimersByTimeAsync(0);
      await streams[0].onEvent({ ...apply, ...invalid });
      expect(streams[0].signal?.aborted).toBe(true);
      expect(acceptLiveApply).not.toHaveBeenCalled();
      expect(subscribeEvents).toHaveBeenCalledTimes(1);
    },
  );

  it("shares the browser stream, then resumes from the last safely processed event", async () => {
    const browser = viewer();
    service.follow(target);
    await jest.advanceTimersByTimeAsync(0);
    await streams[0].onEvent({ ...apply, type: "task.running" });
    service.attach(browser);
    expect(streams[0].signal?.aborted).toBe(true);
    browser.abort.abort();
    await jest.advanceTimersByTimeAsync(0);
    expect(streams).toHaveLength(2);
    expect(streams[1].afterSequence).toBe(7);
    await streams[1].onEvent({ ...apply, sequence: 8 });
    expect(acceptLiveApply).toHaveBeenCalledTimes(1);
  });

  it("does not start a second stream for a connected author or reopen dispatched work", async () => {
    const browser = viewer();
    service.attach(browser);
    service.follow(target);
    service.dispatched(browser, target.requestId);
    browser.abort.abort();
    await jest.advanceTimersByTimeAsync(0);
    expect(subscribeEvents).not.toHaveBeenCalled();
  });

  it("does not let a different tenant or a stale command suppress fresh work", async () => {
    service.attach({ ...viewer(), tenantId: "other" });
    service.follow(target);
    await jest.advanceTimersByTimeAsync(0);
    service.follow({ ...target, afterSequence: 20, requestId: "new" });
    await jest.advanceTimersByTimeAsync(0);
    await streams[0].onEvent(apply);
    expect(streams[0].signal?.aborted).toBe(true);
    expect(acceptLiveApply).not.toHaveBeenCalled();
    expect(streams[1].signal?.aborted).toBe(false);
    expect(streams[1].afterSequence).toBe(20);
    service.onModuleDestroy();
    expect(streams[1].signal?.aborted).toBe(true);
  });

  it("bounds concurrent watches, expires inactive ones and never retries a broken stream in a loop", async () => {
    for (let index = 0; index < 12; index += 1)
      service.follow({ ...target, sessionId: String(index) });
    await jest.advanceTimersByTimeAsync(0);
    expect(streams).toHaveLength(8);
    await streams[0].onError?.({ code: "permission_revoked" } as never);
    expect(streams[0].signal?.aborted).toBe(true);
    await jest.advanceTimersByTimeAsync(181_000);
    expect(streams.every((stream) => stream.signal?.aborted)).toBe(true);
    expect(streams).toHaveLength(8);
    service.follow(target);
    await jest.advanceTimersByTimeAsync(0);
    expect(streams).toHaveLength(9);
  });
});
