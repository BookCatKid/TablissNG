import * as DB from "./db";
import { extension, indexeddb } from "./storage";
import { decodeSyncStorage, encodeSyncValue } from "./storageChunks";
import { subscribe } from "./stream";

beforeEach(() => {
  rstest.stubGlobal("window", new EventTarget());
});
afterEach(() => {
  rstest.unstubAllGlobals();
});

test("a later sync save retries failed changes without overwriting newer edits", async () => {
  const db = DB.init();
  const stored: Record<string, unknown> = {};
  const failure = new Error("rate limited");
  let first = true;
  const sync = {
    get: async () => ({ ...stored }),
    set: async (updates: Record<string, unknown>) => {
      if (first) {
        first = false;
        DB.put(db, "focus", true);
        throw failure;
      }
      Object.assign(stored, updates);
    },
  };
  rstest.stubGlobal("browser", {
    storage: { sync, onChanged: { addListener: () => {} } },
  });
  const storage = await extension(db, "cfg", "sync");
  const errors: Error[] = [];
  subscribe(storage.errors, (error) => errors.push(error));
  DB.put(db, "locale", "es");
  DB.put(db, "focus", false);
  DB.put(db, "accent", "red");
  expect(await storage.flush()).toBe(false);
  expect(errors[0].cause).toBe(failure);
  stored["cfg/accent"] = "blue"; // A second tab saved while this one was waiting.
  expect(await storage.flush()).toBe(true);
  expect(stored).toEqual({
    "cfg/locale": "es",
    "cfg/focus": true,
    "cfg/accent": "blue",
  });
});

test("an oversized sync value does not block later unrelated saves", async () => {
  const db = DB.init();
  const set = rstest.fn(async () => {});
  rstest.stubGlobal("browser", {
    storage: {
      sync: { get: async () => ({}), set },
      onChanged: { addListener: () => {} },
    },
  });
  const storage = await extension(db, "cfg", "sync");
  DB.put(db, "data/links", "x".repeat(110_000));
  expect(await storage.flush()).toBe(false);
  DB.put(db, "locale", "es");
  expect(await storage.flush()).toBe(true);
  expect(set).toHaveBeenCalledWith({ "cfg/locale": "es" });
});

test("synchronous IndexedDB transaction failure does not stall scheduled saves", async () => {
  const db = DB.init();
  const failure = new Error("closed");
  const writes: string[] = [];
  const completed = Promise.withResolvers<void>();
  const connection = {
    transaction: (_: string, mode: string) => {
      if (mode === "readwrite" && !db.cache.has("second")) throw failure;
      const read = () => ({ result: [] });
      const tx = {
        objectStore: () => ({
          getAll: read,
          getAllKeys: read,
          put: (_: unknown, key: string) => writes.push(key),
        }),
        oncomplete: () => {},
      };
      queueMicrotask(() => {
        tx.oncomplete();
        if (mode === "readwrite") completed.resolve();
      });
      return tx;
    },
  };
  rstest.stubGlobal("indexedDB", {
    open: () => {
      const request = { result: connection, onsuccess: () => {} };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  });
  const storage = await indexeddb(db, "cfg");
  const failed = Promise.withResolvers<Error>();
  subscribe(storage.errors, failed.resolve);
  DB.put(db, "first", 1);
  expect((await failed.promise).cause).toBe(failure);
  DB.put(db, "second", 2);
  await completed.promise;
  expect(writes).toEqual(["second"]);
});

test("a failed cleanup retries only stale chunks, preserving a newer generation", async () => {
  const db = DB.init();
  const stored = encodeSyncValue("cfg", "notes", "a".repeat(30000)).updates;
  let failures = 2;
  const sync = {
    get: async () => ({ ...stored }),
    set: async (updates: Record<string, unknown>) => {
      Object.assign(stored, updates);
    },
    remove: async (keys: string[]) => {
      if (failures-- > 0) {
        throw new Error("rate limited");
      }
      for (const key of keys) delete stored[key];
    },
  };
  rstest.stubGlobal("browser", {
    storage: { sync, onChanged: { addListener: () => {} } },
  });
  const storage = await extension(db, "cfg", "sync");
  DB.put(db, "notes", "b".repeat(30000));
  expect(await storage.flush()).toBe(false);
  const latest = encodeSyncValue("cfg", "notes", "c".repeat(30000)).updates;
  Object.assign(stored, latest);
  DB.put(db, "focus", true);
  expect(await storage.flush()).toBe(true);
  expect(stored["cfg/focus"]).toBe(true);
  DB.put(db, "locale", "es");
  expect(await storage.flush()).toBe(true);
  expect(Object.keys(stored).sort()).toEqual(
    [...Object.keys(latest), "cfg/focus", "cfg/locale"].sort(),
  );
  expect(decodeSyncStorage(stored, "cfg").entries).toContainEqual([
    "notes",
    "c".repeat(30000),
  ]);
});
