import { DB } from "../lib";
import {
  getMediaCacheId,
  MEDIA_CACHE_KEY,
  migrateMediaCache,
} from "./mediaCache";
import { claimMediaCacheId } from "./mediaCacheStorage";
import { cache, db } from "./state";

rstest.mock("./state", () => ({ db: DB.init(), cache: DB.init() }));
rstest.mock("./mediaCacheStorage", () => ({
  claimMediaCacheId: rstest.fn(
    async ({ candidate }: { candidate: string }) => candidate,
  ),
}));
const media = {
  items: [new File(["local image"], "image.png")],
  cursor: 0,
  rotated: 1,
  deps: [],
};
beforeEach(() => {
  rstest.stubGlobal("BUILD_TARGET", "web");
  db.cache.clear();
  cache.cache.clear();
});

test.each(["local-media", "synced-foreign-media"])(
  "migrates local uploads even if sync already changed the background ID to %s",
  async (id) => {
    DB.put(db, "background", { id, key: MEDIA_CACHE_KEY, display: {} });
    DB.put(cache, "local-media", media);
    await migrateMediaCache();
    expect(DB.get(cache, getMediaCacheId())).toBe(media);
    expect(DB.get(cache, "local-media")).toBe(media);
    expect(DB.get(cache, MEDIA_CACHE_KEY)).toBeUndefined();
    expect(DB.get(db, "background").id).toBe(id);
    await migrateMediaCache();
    expect(Array.from(DB.prefix(cache, ""))).toHaveLength(2);
  },
);

test("prefers the currently selected media collection when several old collections exist", async () => {
  DB.put(cache, "older", { ...media });
  DB.put(cache, "current", media);
  DB.put(db, "background", {
    id: "current",
    key: MEDIA_CACHE_KEY,
    display: {},
  });
  await migrateMediaCache();
  expect(DB.get(cache, getMediaCacheId())).toBe(media);
  expect(DB.get(cache, "older")).toBeDefined();
});

test("retains an intentionally emptied local collection instead of resurrecting old uploads", async () => {
  const empty = { ...media, items: [] };
  DB.put(cache, MEDIA_CACHE_KEY, empty);
  DB.put(cache, "old", media);
  await migrateMediaCache();
  expect(DB.get(cache, MEDIA_CACHE_KEY)).toBe(empty);
});

test("ignores remote-image caches when media is inactive", async () => {
  const remote = { items: [{ url: "https://example.com/image.jpg" }] };
  DB.put(cache, "remote", remote);
  DB.put(cache, "empty-api", { items: [] });
  await migrateMediaCache();
  expect(DB.get(cache, MEDIA_CACHE_KEY)).toBeUndefined();
  expect(DB.get(cache, "remote")).toBe(remote);
});

test("recognizes the original raw File[] format", async () => {
  DB.put(cache, "old-uploads", media.items);
  await migrateMediaCache();
  expect(getMediaCacheId()).toBe("old-uploads");
  expect(DB.get(cache, getMediaCacheId())).toBe(media.items);
});

test("uses the collection claimed by another tab despite different synced settings", async () => {
  DB.put(cache, "first", media);
  DB.put(cache, "second", { ...media });
  DB.put(db, "background", { id: "second", key: MEDIA_CACHE_KEY, display: {} });
  rstest.mocked(claimMediaCacheId).mockResolvedValueOnce("first");
  await migrateMediaCache();
  expect(getMediaCacheId()).toBe("first");
  expect(DB.get(db, "background").id).toBe("second");
});

test("incomplete sync selects only the configured local collection", async () => {
  DB.put(db, "background", { id: "chosen", key: MEDIA_CACHE_KEY, display: {} });
  DB.put(cache, "other", media);
  await migrateMediaCache(false);
  expect(getMediaCacheId()).toBe(MEDIA_CACHE_KEY);
  DB.put(cache, "chosen", media);
  await migrateMediaCache(false);
  expect(getMediaCacheId()).toBe("chosen");
});
