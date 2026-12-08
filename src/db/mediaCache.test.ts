import { DB } from "../lib";
import {
  getMediaCacheId,
  MEDIA_CACHE_KEY,
  migrateMediaCache,
} from "./mediaCache";
import { cache, db } from "./state";

rstest.mock("./state", () => ({ db: DB.init(), cache: DB.init() }));
const media = {
  items: [new File(["local image"], "image.png")],
  cursor: 0,
  rotated: 1,
  deps: [],
};
beforeEach(() => {
  db.cache.clear();
  cache.cache.clear();
});

test.each(["local-media", "synced-foreign-media"])(
  "migrates local uploads even if sync already changed the background ID to %s",
  (id) => {
    DB.put(db, "background", { id, key: MEDIA_CACHE_KEY, display: {} });
    DB.put(cache, "local-media", media);
    migrateMediaCache();
    expect(DB.get(cache, getMediaCacheId())).toBe(media);
    expect(DB.get(cache, "local-media")).toBe(media);
    expect(DB.get(cache, MEDIA_CACHE_KEY)).toBeUndefined();
    expect(DB.get(db, "background").id).toBe(id);
    migrateMediaCache();
    expect(Array.from(DB.prefix(cache, ""))).toHaveLength(2);
  },
);

test("prefers the currently selected media collection when several old collections exist", () => {
  DB.put(cache, "older", { ...media });
  DB.put(cache, "current", media);
  DB.put(db, "background", {
    id: "current",
    key: MEDIA_CACHE_KEY,
    display: {},
  });
  migrateMediaCache();
  expect(DB.get(cache, getMediaCacheId())).toBe(media);
  expect(DB.get(cache, "older")).toBeDefined();
});

test("retains an intentionally emptied local collection instead of resurrecting old uploads", () => {
  const empty = { ...media, items: [] };
  DB.put(cache, MEDIA_CACHE_KEY, empty);
  DB.put(cache, "old", media);
  migrateMediaCache();
  expect(DB.get(cache, MEDIA_CACHE_KEY)).toBe(empty);
});

test("ignores remote-image caches when media is inactive", () => {
  const remote = { items: [{ url: "https://example.com/image.jpg" }] };
  DB.put(cache, "remote", remote);
  DB.put(cache, "empty-api", { items: [] });
  migrateMediaCache();
  expect(DB.get(cache, MEDIA_CACHE_KEY)).toBeUndefined();
  expect(DB.get(cache, "remote")).toBe(remote);
});
