import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { authService } from "~/modules/Auth/authService";
import { clearLocalSession } from "~/modules/Auth/authStore";

const TAB_KEY = "mentingo-edit-tab";

/** Only what recovery uses: one store that keeps its records in a map. */
function stubStorage({ failures = 0 } = {}) {
  const records = new Map<string, unknown>();
  const settle = (result?: unknown) => {
    const request: { result: unknown; onsuccess?: () => void } = { result };
    queueMicrotask(() => request.onsuccess?.());
    return request;
  };
  const store = {
    put: (value: unknown, key: string[]) => records.set(key.join("|"), value),
    delete: (key: string[]) => records.delete(key.join("|")),
    get: (key: string[]) => settle(records.get(key.join("|"))),
    clear: () => records.clear(),
    index: () => ({ openKeyCursor: () => settle(null) }),
  };
  const open = vi.fn(() => {
    const request: {
      result: unknown;
      error?: Error;
      onsuccess?: () => void;
      onerror?: () => void;
    } = { result: { transaction: () => ({ objectStore: () => store }) } };
    const fails = failures-- > 0;
    queueMicrotask(() => (fails ? request.onerror?.() : request.onsuccess?.()));
    return request;
  });
  vi.stubGlobal("indexedDB", { open });
  vi.stubGlobal("IDBKeyRange", { upperBound: vi.fn() });
  return { records, open };
}

const openTab = async () => {
  vi.resetModules();
  return import("./recovery");
};

describe("editing recovery", () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "locks");
  });

  it("tries the storage again after it failed to open once", async () => {
    stubStorage({ failures: 1 });
    const { writeRecovery, readRecovery } = await openTab();
    await writeRecovery("lesson", "saved", "lost");
    await writeRecovery("lesson", "saved", "kept");
    expect(await readRecovery("lesson")).toMatchObject({ value: "kept" });
  });

  it("gives a duplicated tab its own drafts and keeps them across a reload", async () => {
    stubStorage();
    const held = new Set<string>();
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: async (name: string, _options: unknown, callback: (lock: unknown) => unknown) => {
          const free = !held.has(name);
          if (free) held.add(name);
          return callback(free ? {} : null);
        },
      },
    });
    const original = await openTab();
    await original.writeRecovery("lesson", "saved", "original");
    const originalId = sessionStorage.getItem(TAB_KEY);

    const duplicate = await openTab();
    await duplicate.writeRecovery("lesson", "saved", "duplicate");
    expect(await original.readRecovery("lesson")).toMatchObject({ value: "original" });
    expect(sessionStorage.getItem(TAB_KEY)).not.toBe(originalId);

    held.clear();
    const reloaded = await openTab();
    expect(await reloaded.readRecovery("lesson")).toMatchObject({ value: "duplicate" });
  });

  it("keeps drafts when the session expires and clears them on sign-out", async () => {
    const { records } = stubStorage();
    const { writeRecovery } = await openTab();
    await writeRecovery("lesson", "saved", "draft");
    clearLocalSession();
    await new Promise((resolve) => setTimeout(resolve));
    expect(records.size).toBe(1);
    authService.logout();
    await vi.waitFor(() => expect(records.size).toBe(0));
  });
});
