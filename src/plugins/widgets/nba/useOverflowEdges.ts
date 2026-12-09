import { type RefObject, useEffect, useState } from "react";

export type OverflowEdges = { top: boolean; bottom: boolean };

type ScrollBox = Pick<
  HTMLElement,
  "scrollTop" | "clientHeight" | "scrollHeight"
>;

/** Which edges of a scroll box have content hidden past them. */
export function getOverflowEdges({
  scrollTop,
  clientHeight,
  scrollHeight,
}: ScrollBox): OverflowEdges {
  // Allow a pixel for rounding: zoomed and high-density screens scroll by fractions.
  return {
    top: scrollTop > 1,
    bottom: scrollTop + clientHeight < scrollHeight - 1,
  };
}

/**
 * Track which edges of a scroll box have content hidden past them. Watches the
 * box and its children, so wrap the content in one child element to notice
 * when it grows or shrinks.
 */
export function useOverflowEdges(
  ref: RefObject<HTMLElement | null>,
): OverflowEdges {
  const [edges, setEdges] = useState<OverflowEdges>({
    top: false,
    bottom: false,
  });

  useEffect(() => {
    const box = ref.current;
    if (!box) return;

    const update = () => {
      const next = getOverflowEdges(box);
      setEdges((previous) =>
        previous.top === next.top && previous.bottom === next.bottom
          ? previous
          : next,
      );
    };

    box.addEventListener("scroll", update, { passive: true });
    // Reports each element once as watching starts, which sets the first state.
    const observer = new ResizeObserver(update);
    observer.observe(box);
    for (const child of Array.from(box.children)) observer.observe(child);

    return () => {
      box.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [ref]);

  return edges;
}
