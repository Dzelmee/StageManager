import { useCallback, useEffect, useState } from "react";

import { parseHash } from "./route";
import type { Route } from "./route";

export function useHashRoute() {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    function handleChange() {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    }

    window.addEventListener("hashchange", handleChange);
    return () => window.removeEventListener("hashchange", handleChange);
  }, []);

  const navigate = useCallback((page: string, showId?: number) => {
    window.location.hash = showId ? `/${page}/${showId}` : `/${page}`;
  }, []);

  return { ...route, navigate };
}
