import { useEffect, useState } from "react";

/** `matchMedia` is missing in some test environments; there a query simply never matches. */
function matches(query: string): boolean {
  return typeof window !== "undefined" && window.matchMedia?.(query)?.matches === true;
}

export function useMediaQuery(query: string): boolean {
  const [isMatch, setIsMatch] = useState(() => matches(query));

  useEffect(() => {
    const mql = window.matchMedia?.(query);
    if (!mql) return;
    const onChange = () => setIsMatch(mql.matches);
    onChange();
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return isMatch;
}
