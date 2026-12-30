const DATABASE = "mentingo-edit-recovery";
const DRAFTS = "drafts";
const MAX_AGE = 24 * 60 * 60 * 1000;
const TAB_KEY = "mentingo-edit-tab";
let connection: Promise<IDBDatabase> | undefined;

// Two editors under the same signed-in account must not delete each other's
// unsaved draft. A tab's session storage survives a reload.
let currentTab: Promise<string> | undefined;

/** Resolves to false when another open tab already uses the id. */
function claimTab(id: string) {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    navigator.locks
      .request(`${TAB_KEY}:${id}`, { ifAvailable: true }, (lock) => {
        resolve(Boolean(lock));
        // Held until the tab closes or reloads.
        return lock ? new Promise<void>(() => undefined) : undefined;
      })
      .catch(() => resolve(true));
  });
}

async function identifyTab() {
  // Duplicating a tab copies its session storage, id included.
  const existing = sessionStorage.getItem(TAB_KEY);
  if (existing && (await claimTab(existing))) return existing;
  const id = crypto.randomUUID();
  sessionStorage.setItem(TAB_KEY, id);
  await claimTab(id);
  return id;
}

function tabId() {
  currentTab ??= identifyTab().catch((error) => {
    currentTab = undefined;
    throw error;
  });
  return currentTab;
}

function openDatabase() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(DRAFTS).createIndex("updated", "updated");
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Editing storage is blocked"));
    request.onsuccess = () => {
      const database = request.result;
      const store = database.transaction(DRAFTS, "readwrite").objectStore(DRAFTS);
      // Expire records even if the course, version, or tab never opens again.
      const expired = store
        .index("updated")
        .openKeyCursor(IDBKeyRange.upperBound(Date.now() - MAX_AGE));
      expired.onsuccess = () => {
        const cursor = expired.result;
        if (!cursor) return;
        store.delete(cursor.primaryKey);
        cursor.continue();
      };
      // The browser can close the connection on its own, for example when storage is cleared.
      database.onclose = () => {
        connection = undefined;
      };
      resolve(database);
    };
  }).catch((error) => {
    // Let the next edit try again instead of keeping the failure for the whole visit.
    connection = undefined;
    throw error;
  });
  return connection;
}

export type Recovery<Document> = { base: Document; value: Document };

// IndexedDB is best effort. A restricted browser can still save over HTTP.
export async function writeRecovery<Document>(key: string, base: Document, value: Document | null) {
  try {
    const id = await tabId();
    const database = await openDatabase();
    const store = database.transaction(DRAFTS, "readwrite").objectStore(DRAFTS);
    if (value) store.put({ base, value, updated: Date.now() }, [id, key]);
    else store.delete([id, key]);
  } catch {
    // Storage unavailable.
  }
}

export async function readRecovery<Document>(key: string) {
  try {
    const id = await tabId();
    const database = await openDatabase();
    return await new Promise<Recovery<Document> | undefined>((resolve) => {
      const store = database.transaction(DRAFTS).objectStore(DRAFTS);
      const request = store.get([id, key]);
      request.onerror = () => resolve(undefined);
      request.onsuccess = () => {
        const draft = request.result;
        if (draft?.base && draft.value && Date.now() - draft.updated < MAX_AGE) resolve(draft);
        else resolve(undefined);
      };
    });
  } catch {
    return undefined;
  }
}

export async function clearEditingRecovery() {
  if (typeof indexedDB === "undefined") return;
  try {
    const database = await openDatabase();
    database.transaction(DRAFTS, "readwrite").objectStore(DRAFTS).clear();
  } catch {
    // Logging out must be possible even when browser storage is disabled.
  }
}
