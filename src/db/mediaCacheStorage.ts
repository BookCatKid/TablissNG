/** Select one device-local upload collection, even when tabs start together. */
export async function claimMediaCacheId({
  candidate,
  firefox,
}: {
  candidate: string;
  firefox: boolean;
}): Promise<string> {
  const key = "background/image/cache-id";
  if (firefox) {
    return navigator.locks.request("tabliss/media-cache", async () => {
      const storageKey = `tabliss/cache/${key}`;
      const stored = (await browser.storage.local.get(storageKey))[storageKey];
      if (typeof stored === "string") return stored;
      await browser.storage.local.set({ [storageKey]: candidate });
      return candidate;
    });
  }

  return new Promise((resolve, reject) => {
    const open = indexedDB.open("tabliss/cache", 1);
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => open.result.createObjectStore("changes");
    open.onsuccess = () => {
      const connection = open.result;
      const transaction = connection.transaction("changes", "readwrite");
      const store = transaction.objectStore("changes");
      let selected = candidate;
      const read = store.get(key);
      read.onsuccess = () => {
        if (typeof read.result === "string") selected = read.result;
        else store.put(candidate, key);
      };
      transaction.oncomplete = () => {
        connection.close();
        resolve(selected);
      };
      transaction.onabort = () => {
        connection.close();
        reject(transaction.error);
      };
    };
  });
}

/** Commit legacy cache entries before deleting their original database. */
export async function restoreLegacyCache(
  entries: [string, unknown][],
  firefox: boolean,
): Promise<[string, unknown][]> {
  if (firefox) {
    return navigator.locks.request("tabliss/media-cache", async () => {
      const keys = entries.map(([id]) => `tabliss/cache/${id}`);
      const stored = await browser.storage.local.get(keys);
      const updates: Record<string, unknown> = {};
      const restored: [string, unknown][] = entries.map(([id, value]) => {
        const key = `tabliss/cache/${id}`;
        if (!(key in stored)) updates[key] = value;
        return [id, key in stored ? stored[key] : value];
      });
      await browser.storage.local.set(updates);
      return restored;
    });
  }
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("tabliss/cache", 1);
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => open.result.createObjectStore("changes");
    open.onsuccess = () => {
      const connection = open.result;
      const transaction = connection.transaction("changes", "readwrite");
      const store = transaction.objectStore("changes");
      const restored: [string, unknown][] = [];
      for (const [id, value] of entries) {
        const read = store.get(id);
        read.onsuccess = () => {
          if (read.result === undefined) store.put(value, id);
          restored.push([id, read.result === undefined ? value : read.result]);
        };
      }
      transaction.oncomplete = () => {
        connection.close();
        resolve(restored);
      };
      transaction.onabort = () => {
        connection.close();
        reject(transaction.error);
      };
    };
  });
}
