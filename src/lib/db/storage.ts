import { capture } from "../../errorHandler";
import * as DB from "./db";
import {
  decodeSyncStorage,
  encodeSyncValue,
  getSyncStorageUsage,
  SYNC_TOTAL_QUOTA_BYTES,
  syncChunkDeletes,
  syncOrphanChunkDeletes,
  syncStorageBytes,
} from "./storageChunks";
import { publishSyncStorageUsage } from "./storageQuota";
import * as Stream from "./stream";

interface Persistence {
  errors: Stream.Stream<StorageError>;
  flush: (options?: { migration: boolean }) => Promise<boolean>;
  incomplete?: boolean;
}

const EXTENSION_SAVE_BATCH_TIMEOUT = 1000; // 1s

export const indexeddb = async (
  db: DB.Database,
  name: string,
): Promise<Persistence> => {
  const mapError = (message: string, cause?: unknown) =>
    new StorageError(`IndexedDB: ${name}: ${message}`, { cause });

  const conn = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(name, 1);
    open.onerror = () => reject(mapError("Cannot open database", open.error));
    open.onblocked = () => {
      open.onsuccess = () => open.result.close();
      reject(mapError("Database upgrade blocked"));
    };
    open.onupgradeneeded = () => open.result.createObjectStore("changes");
    open.onsuccess = () => resolve(open.result);
  });
  conn.onversionchange = () => conn.close();

  try {
    // Both requests read the same snapshot in primary key order.
    const tx = conn.transaction("changes", "readonly");
    const store = tx.objectStore("changes");
    const keys = store.getAllKeys();
    const values = store.getAll();
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    const records = values.result;
    DB.atomic(db, (update) => {
      keys.result.forEach((key, index) => {
        if (typeof key === "string") DB.put(update, key, records[index]);
      });
    });
  } catch (error) {
    conn.close();
    throw mapError("Cannot read changes from store", error);
  }

  return batch(
    db,
    (changes) =>
      new Promise<void>((resolve, reject) => {
        const tx = conn.transaction("changes", "readwrite");
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        try {
          const store = tx.objectStore("changes");
          for (const [key, val] of changes) {
            if (val === undefined) store.delete(key);
            else store.put(val, key);
          }
        } catch (error) {
          // A synchronous put failure must roll back earlier operations too.
          tx.abort();
          reject(error);
        }
      }),
    (error) => mapError("Cannot write changes to store", error),
  );
};

/** Web Extension storage provider */
export const extension = async (
  db: DB.Database,
  name: string,
  area: "local" | "sync" | "managed",
): Promise<Persistence> => {
  // Map errors to a standard format
  const mapError = (message: string, err: unknown) =>
    new StorageError(`Extension[${area}]: ${name}: ${message}`, {
      cause: err instanceof Error ? err : undefined,
    });

  const storageArea = browser.storage[area];

  const publishUsage = (stored: Record<string, unknown>): void => {
    if (area === "sync") {
      publishSyncStorageUsage(getSyncStorageUsage(stored, name));
    }
  };

  let incomplete = false;
  try {
    const stored = await storageArea.get();
    if (area === "sync") {
      const decoded = decodeSyncStorage(stored, name);
      incomplete = decoded.incomplete;
      decoded.entries.forEach(([key, value]) => DB.put(db, key, value));
      publishUsage(stored);
    } else {
      for (const [key, value] of Object.entries(stored)) {
        if (key.startsWith(`${name}/`))
          DB.put(db, key.slice(name.length + 1), value);
      }
    }
  } catch (error) {
    throw mapError("Cannot read from storage", error);
  }

  // Only sync storage provides a fresh snapshot to compare before retrying.
  const retries = new Map<string, { previous: unknown; value: unknown }>();
  const cleanup = new Set<string>();
  const persistence = batch(
    db,
    async (changes) => {
      if (area === "sync") {
        const stored = await storageArea.get();
        // A committed replacement only needs its obsolete chunks removed.
        if (cleanup.size) {
          try {
            const stale = syncOrphanChunkDeletes(stored, name, cleanup);
            if (stale.length) {
              await storageArea.remove(stale);
              stale.forEach((key) => delete stored[key]);
            }
            cleanup.clear();
          } catch (error) {
            // Old chunks can wait. The current edit still needs to be saved.
            capture(mapError("Cannot remove stale sync chunks", error));
          }
        }

        for (const [key, { previous, value }] of retries) {
          if (
            !changes.has(key) &&
            JSON.stringify(stored[`${name}/${key}`]) ===
              JSON.stringify(previous)
          )
            changes.set(key, value);
        }
        retries.clear();
        const currentChunkSets = decodeSyncStorage(stored, name).chunkSets;
        const updates: Record<string, unknown> = {};
        const deletes: string[] = [];
        const changedKeys = new Set<string>();

        for (const [key, val] of changes) {
          changedKeys.add(key);
          const previousChunkSet = currentChunkSets.get(key);

          if (val === undefined) {
            deletes.push(...syncChunkDeletes(name, key, previousChunkSet));
            continue;
          }

          const encoded = encodeSyncValue(name, key, val, previousChunkSet);
          Object.assign(updates, encoded.updates);
          deletes.push(...encoded.deletes);
        }

        // Account for stale generations in cleanup and the final quota
        // check.
        deletes.push(...syncOrphanChunkDeletes(stored, name, changedKeys));
        const deleteKeys = Array.from(new Set(deletes));

        const predictedStorage = { ...stored };
        for (const key of deleteKeys) delete predictedStorage[key];
        Object.assign(predictedStorage, updates);
        if (syncStorageBytes(predictedStorage) > SYNC_TOTAL_QUOTA_BYTES) {
          throw new RangeError("Sync storage quota would be exceeded");
        }

        try {
          if (Object.keys(updates).length) {
            await storageArea.set(updates);
            // Never replay successful updates if the subsequent removal fails.
            for (const [key, value] of changes) {
              if (value !== undefined) changes.delete(key);
            }
          }
          if (deleteKeys.length) await storageArea.remove(deleteKeys);
        } catch (error) {
          if (deleteKeys.length) changedKeys.forEach((key) => cleanup.add(key));
          if (!(
            error instanceof Error &&
            /quota_bytes|QuotaExceededError/i.test(error.toString())
          )) {
            for (const [key, value] of changes) {
              retries.set(key, { previous: stored[`${name}/${key}`], value });
            }
          }
          throw error;
        }

        // A failed usage refresh must not replay a committed write.
        try {
          const postWriteStorage = await storageArea.get();
          const orphanedChunks = syncOrphanChunkDeletes(
            postWriteStorage,
            name,
            changedKeys,
          );
          if (orphanedChunks.length > 0) {
            await storageArea.remove(orphanedChunks);
            const cleanedStorage = { ...postWriteStorage };
            orphanedChunks.forEach((key) => delete cleanedStorage[key]);
            publishUsage(cleanedStorage);
          } else {
            publishUsage(postWriteStorage);
          }
        } catch (error) {
          capture(mapError("Cannot refresh sync storage after saving", error));
        }

        return;
      }

      const changesArray = Array.from(changes);
      const updates = Object.fromEntries(
        changesArray
          .filter(([, val]) => val !== undefined)
          .map(([key, val]) => [`${name}/${key}`, val]),
      );
      const deletes = changesArray
        .filter(([, val]) => val === undefined)
        .map(([key]) => `${name}/${key}`);

      if (Object.keys(updates).length) await storageArea.set(updates);
      if (deletes.length) await storageArea.remove(deletes);
    },
    (error) => mapError("Cannot write changes to storage", error),
    EXTENSION_SAVE_BATCH_TIMEOUT,
  );

  if (area === "sync") {
    browser.storage.onChanged.addListener((_changes, changedArea) => {
      if (changedArea !== "sync") return;
      storageArea
        .get()
        .then(publishUsage)
        .catch((error) =>
          capture(mapError("Cannot read sync-storage usage", error)),
        );
    });
  }
  return { ...persistence, incomplete };
};

const batch = (
  db: DB.Database,
  write: (changes: Map<string, unknown>) => Promise<void>,
  mapError: (error: unknown) => StorageError,
  timeout = 0,
): Persistence => {
  const errors = Stream.init<StorageError>();
  const pending = new Map<string, unknown>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writing: Promise<boolean> | undefined;

  let migrationPending = false;
  const flush: Persistence["flush"] = async (options) => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    while (writing) await writing;
    if (!pending.size) return true;

    if (options?.migration) migrationPending = true;
    const changes = new Map(pending);
    pending.clear();
    writing = write(changes)
      .then(
        () => {
          migrationPending = false;
          return true;
        },
        (error) => {
          // A partial save would make the next startup skip the legacy import.
          if (migrationPending) {
            for (const [key, value] of changes) {
              if (!pending.has(key)) pending.set(key, value);
            }
          }
          Stream.publish(errors, mapError(error));
          return false;
        },
      )
      .finally(() => {
        writing = undefined;
      });
    return writing;
  };

  DB.listen(db, ([key, value]) => {
    pending.set(key, value);
    timer ??= setTimeout(flush, timeout);
  });
  window.addEventListener("beforeunload", () => {
    if (timer !== undefined) void flush();
  });
  return { errors, flush };
};

/** Storage Error */
class StorageError extends Error {
  override name = "StorageError";
}
