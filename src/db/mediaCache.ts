import { DB } from "../lib";
import { claimMediaCacheId } from "./mediaCacheStorage";
import { cache, db } from "./state";

// Uploads belong to this device, not to a synced background instance ID.
export const MEDIA_CACHE_KEY = "background/image";

export const MEDIA_CACHE_ID_KEY = "background/image/cache-id";

export function getMediaCacheId(): string {
  const id = DB.get(cache, MEDIA_CACHE_ID_KEY);
  return typeof id === "string" ? id : MEDIA_CACHE_KEY;
}

/** Both upload formats used by previous releases. Empty arrays need a known ID. */
export function isMediaCache(value: unknown, allowEmpty = false): boolean {
  const items = Array.isArray(value)
    ? value
    : value && typeof value === "object" && "items" in value
      ? value.items
      : undefined;
  return (
    Array.isArray(items) &&
    (allowEmpty || items.length > 0) &&
    items.every((item) => item instanceof File)
  );
}

/** Remember the local upload collection without moving files or changing sync. */
export async function migrateMediaCache(allowFallback = true): Promise<void> {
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
  let candidate = getMediaCacheId();
  if (DB.get(cache, candidate) === undefined) {
    const existing = entries.find(([id, value]) =>
      isMediaCache(value, id === preferredId),
    );
    // A failed legacy migration may be retried on the next visit. Do not
    // permanently select an empty fallback before its files can be loaded.
    if (!existing || (!allowFallback && existing[0] !== preferredId)) return;
    candidate = existing[0];
  }
  const selected = await claimMediaCacheId({
    candidate,
    firefox: BUILD_TARGET === "firefox",
  });
  DB.put(cache, MEDIA_CACHE_ID_KEY, selected);
}
