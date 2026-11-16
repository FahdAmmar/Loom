import { useEffect, useState, type RefObject } from "react";

/** How far outside the screen counts as "near", so the work is done before it is scrolled to. */
const NEAR_MARGIN = "400px 0px";

/**
 * Whether `ref`'s element is on or near the screen. Observes only while `enabled`, so the large
 * majority of elements (the ones nobody is looking for) cost nothing. Where
 * `IntersectionObserver` does not exist (jsdom) everything counts as near.
 */
export function useNearViewport(ref: RefObject<Element | null>, enabled: boolean): boolean {
  const [isNear, setIsNear] = useState(() => typeof IntersectionObserver === "undefined");

  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => setIsNear(entries[entries.length - 1].isIntersecting),
      { rootMargin: NEAR_MARGIN },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, enabled]);

  return enabled && isNear;
}
