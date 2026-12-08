import { DB } from "../lib";
import { importStore } from "./action";
import {
  getMediaCacheId,
  isMediaCache,
  MEDIA_CACHE_ID_KEY,
  MEDIA_CACHE_KEY,
} from "./mediaCache";
import { restoreLegacyCache } from "./mediaCacheStorage";
import { cache, db } from "./state";

/** Migrate extension data */
const migrateExtension = async (): Promise<void> => {
  const key = "persist:data";
  const stored = await browser.storage.sync.get(key);
  if (stored[key]) {
    // Migrate if new database is empty
    if (db.cache.size === 0) {
      importStore(stored[key]);
    }
    await migrateCache();
    clearDangling();
    await browser.storage.sync.remove(key);
  }
};

/** Migrate web data */
const migrateWeb = async (): Promise<void> => {
  const key = "tabliss/data/persist:data";
  const data = localStorage.getItem(key);
  if (data) {
    // Retry cache migration even if a previous attempt already saved config.
    if (db.cache.size === 0) importStore(JSON.parse(data));
    await migrateCache();
    clearDangling();
    localStorage.removeItem(key);
  }
};

/** Check and migrate data */
export const migrate = BUILD_TARGET === "web" ? migrateWeb : migrateExtension;

/** Migrate cache data */
const migrateCache = async (): Promise<void> => {
  const data = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const open = indexedDB.open("tabliss", 3);
    open.onerror = () => reject(open.error);
    open.onblocked = () =>
      reject(
        new Error(
          "Close older Tabliss tabs and reload to migrate uploaded backgrounds",
        ),
      );
    open.onsuccess = () => {
      const connection = open.result;
      if (!connection.objectStoreNames.contains("cache")) {
        connection.close();
        resolve({});
        return;
      }
      const transaction = connection.transaction("cache");
      const read = transaction.objectStore("cache").get("persist:cache");
      transaction.onabort = () => {
        connection.close();
        reject(transaction.error);
      };
      transaction.oncomplete = () => {
        connection.close();
        resolve(read.result ?? {});
      };
    };
  });
  const used = findUsedIds();
  const entries = Object.entries(data).filter(
    ([id, value]) =>
      (used.has(id) || isMediaCache(value)) && DB.get(cache, id) === undefined,
  );
  const restored = await restoreLegacyCache(
    entries,
    BUILD_TARGET === "firefox",
  );
  for (const [id, value] of restored) DB.put(cache, id, value);
  indexedDB.deleteDatabase("tabliss");
};

/** Find all used plugin IDs in the database */
const findUsedIds = (): Set<string> => {
  const used = new Set<string>([
    MEDIA_CACHE_KEY,
    MEDIA_CACHE_ID_KEY,
    getMediaCacheId(),
  ]);
  used.add(DB.get(db, "background").id);
  for (const [, val] of DB.prefix(db, "widget/")) {
    if (val !== null) used.add(val.id);
  }
  return used;
};

/** Find and remove dangling data stored from previous versions */
const clearDangling = (): void => {
  const used = findUsedIds();
  for (const [key] of DB.prefix(db, "data/")) {
    if (!used.has(key.substring(5))) DB.del(db, key);
  }
  for (const [key, value] of cache) {
    if (!used.has(key) && !isMediaCache(value)) DB.del(cache, key);
  }
};
