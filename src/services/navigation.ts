import { useCallback, useEffect, useState } from "react";

const PAGES = [
  "dashboard",
  "repertoire",
  "shows",
  "setlists",
  "checklist",
  "members",
  "equipment",
  "files",
  "profile",
  "stage",
];

// mesmo teto da coluna Int do banco: acima disso a API responde 400
const MAX_ID = 2_147_483_647;

type Route = { page: string; showId: number | null };

// ex: #/setlists/12
function parseHash(): Route {
  const [page, id] = window.location.hash.replace(/^#\/?/, "").split("/");
  const showId = Number(id);

  return {
    page: PAGES.includes(page) ? page : "dashboard",
    showId: Number.isInteger(showId) && showId > 0 && showId <= MAX_ID ? showId : null,
  };
}

export function useHashRoute() {
  const [route, setRoute] = useState<Route>(parseHash);

  useEffect(() => {
    function handleChange() {
      setRoute(parseHash());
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
