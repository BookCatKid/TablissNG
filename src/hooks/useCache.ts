import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";

import { capture } from "../errorHandler";
import type { Cache, Loader } from "../plugins/types";
import { MINUTES, SECONDS, wrap } from "../utils";
import { usePageVisible } from "./usePageVisible";
import { useTime } from "./useTime";

/** Refresh on each new tab for a zero interval. A null interval disables requests. */
export function useCachedEffect<T extends { timestamp: number }>(
  { cache, setCache, loader }: Cache<T> & { loader: Loader },
  load: (signal: AbortSignal) => Promise<T>,
  interval: number | null,
  deps: unknown[] = [],
) {
  const visible = usePageVisible();
  const requestRef = useRef<AbortController | null>(null);
  const [failure, setFailure] = useState<{
    cache?: T;
    retryAt: number;
    error: Error;
  }>();
  const failed = failure?.cache === cache ? failure : undefined;
  const [loading, setLoading] = useState(false);
  const depsRef = useRef(deps);
  const loadedRef = useRef(false);
  const enabled = interval !== null;

  const refresh = useEffectEvent(async () => {
    if (requestRef.current || document.hidden) return;
    const controller = new AbortController();
    requestRef.current = controller;

    const timeout = setTimeout(
      () => controller.abort(new Error("Widget refresh timed out")),
      10 * SECONDS,
    );
    loader.push();
    setLoading(true);
    try {
      const next = await load(controller.signal);
      if (requestRef.current !== controller) return;
      controller.signal.throwIfAborted();
      loadedRef.current = true;
      setFailure(undefined);
      setCache(next);
    } catch (error) {
      if (requestRef.current !== controller) return;
      capture(error);
      controller.abort();
      setFailure({
        cache,
        retryAt: Date.now() + MINUTES,
        error: error instanceof Error ? error : new Error(String(error)),
      });
    } finally {
      clearTimeout(timeout);
      loader.pop();
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  });

  // A different location or provider invalidates the data. Changing the interval does not.
  useEffect(() => {
    if (!areDepsEqual(depsRef.current, deps)) {
      depsRef.current = deps;
      setCache(undefined);
      setFailure(undefined);
      setLoading(false);
    }
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
      loadedRef.current = false;
    };
  }, [enabled, setCache, ...deps]);

  useEffect(() => {
    if (!visible || interval === null || loading) return;
    if (!failed && cache?.timestamp && interval === 0 && loadedRef.current)
      return;
    const expires =
      cache?.timestamp && interval ? cache.timestamp + interval : 0;
    const due = failed?.retryAt ?? expires;
    const timer = setTimeout(refresh, Math.max(0, due - Date.now()));
    return () => clearTimeout(timer);
  }, [visible, interval, cache, failed, loading, ...deps]);

  return { loading: enabled && loading, error: failed?.error };
}

export type RotatingCache<Item> = {
  items: Item[];
  cursor: number;
  rotated: number;
  deps: unknown[];
};

/**
 * A cache which rotates through a list of items
 */
export function useRotatingCache<T>(
  fetch: () => Promise<T[]>,
  { cache, setCache }: Cache<RotatingCache<T>>,
  timeout: number,
  deps: unknown[],
  sortOrder?: "sequence" | "random",
): T | undefined {
  const isValidCache =
    !!cache &&
    Array.isArray(cache.items) &&
    typeof cache.cursor === "number" &&
    typeof cache.rotated === "number";
  // Find cursor
  const time = useTime("absolute").getTime();
  const boot = useRef(true);
  const cursor = useMemo(() => {
    if (!isValidCache) return 0;
    if (cache.items.length === 0 && (!cache.rotated || !timeout)) {
      // The first fetched item is already new for this tab.
      boot.current = false;
      return 0;
    }

    if (
      (timeout === 0 && boot.current) ||
      (timeout !== 0 && time > cache.rotated + timeout)
    ) {
      const cursor =
        sortOrder === "random" && cache.items.length
          ? Math.floor(Math.random() * cache.items.length)
          : cache.cursor + 1;
      setCache({ ...cache, cursor, rotated: Date.now() });
      boot.current = false;
      return cursor;
    }
    boot.current = false;
    return cache.cursor;
  }, [cache, time, timeout]);

  // Fetch more when cursor reaches end
  useEffect(() => {
    if (
      isValidCache &&
      Array.isArray(cache.items) &&
      cursor >= cache.items.length - 1
    ) {
      // fetch more; preserve up to the last 10 existing items
      fetch()
        .then((items) => {
          if (items.length === 0) {
            return;
          }
          const preserved = cache.items.slice(-10);
          const newItems = [...preserved, ...items];
          // place cursor on the last preserved item so the next rotation moves into new items
          const newCursor = Math.max(0, preserved.length - 1);
          setCache({
            ...cache,
            items: newItems,
            cursor: newCursor,
          });
        })
        .catch(capture);
    }
  }, [cursor]);

  // Refresh of deps change
  useEffect(() => {
    if (!isValidCache || !areDepsEqual(deps, cache?.deps ?? [])) {
      fetch()
        .then((items) =>
          setCache({ items, cursor: 0, rotated: Date.now(), deps }),
        )
        .catch((error) => {
          capture(error);
          if (!isValidCache && timeout > 0)
            setCache({ items: [], cursor: 0, rotated: Date.now(), deps });
        });
    }
  }, [cache?.deps, ...deps]);

  if (!isValidCache) return undefined;
  const { items } = cache;
  if (!Array.isArray(items) || typeof cursor !== "number") return undefined;

  // Final safety check to ensure cursor is within bounds for the current render
  if (items.length === 0) return undefined;
  const safeCursor = wrap(cursor, items.length);

  return items[safeCursor];
}

/**
 * Implementation adapted from react's hook source.
 * Too bad they do not export it.
 */
function areDepsEqual(prevDeps: unknown[], nextDeps: unknown[]) {
  for (let i = 0; i < prevDeps.length && i < nextDeps.length; i++) {
    if (Object.is(nextDeps[i], prevDeps[i])) {
      continue;
    }
    return false;
  }
  return true;
}
