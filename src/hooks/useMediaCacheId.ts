import { cache } from "../db/cache";
import { MEDIA_CACHE_ID_KEY, MEDIA_CACHE_KEY } from "../db/mediaCache";
import { useValue } from "../lib/db/react";

export function useMediaCacheId(): string {
  const id = useValue(cache, MEDIA_CACHE_ID_KEY);
  return typeof id === "string" ? id : MEDIA_CACHE_KEY;
}
