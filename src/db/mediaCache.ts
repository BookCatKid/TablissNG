import { DB } from "../lib";
import { cache, db } from "./state";

// Uploads belong to this device, not to a synced background instance ID.
export const MEDIA_CACHE_KEY = "background/image";

export const MEDIA_CACHE_ID_KEY = "background/image/cache-id";

export function getMediaCacheId(): string {
  const id = DB.get(cache, MEDIA_CACHE_ID_KEY);
  return typeof id === "string" ? id : MEDIA_CACHE_KEY;
}

/** Remember the local upload collection without moving files or changing sync. */
export function migrateMediaCache(): void {
  if (DB.get(cache, getMediaCacheId()) !== undefined) return;
  const background = DB.get(db, "background");
  const settings = Object.fromEntries(DB.prefix(db, ""));
  const preferredId =
    background?.key === MEDIA_CACHE_KEY
      ? background.id
      : settings["background/id/background/image"];
  const entries = Array.from(cache);
  entries.sort(
    ([left], [right]) =>
      Number(right === preferredId) - Number(left === preferredId),
  );
  for (const [id, value] of entries) {
    if (
      value &&
      typeof value === "object" &&
      "items" in value &&
      Array.isArray(value.items) &&
      (id === preferredId || value.items.length > 0) &&
      value.items.every((item) => item instanceof File)
    ) {
      DB.put(cache, MEDIA_CACHE_ID_KEY, id);
      return;
    }
  }
}
