// mesmo teto da coluna Int do banco: acima disso a API responde 400
const MAX_ID = 2_147_483_647;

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

export type Route = { page: string; showId: number | null };

// ex: #/setlists/12
export function parseHash(hash: string): Route {
  const [page, id] = hash.replace(/^#\/?/, "").split("/");
  const showId = Number(id);

  return {
    page: PAGES.includes(page) ? page : "dashboard",
    showId:
      Number.isInteger(showId) && showId > 0 && showId <= MAX_ID
        ? showId
        : null,
  };
}
