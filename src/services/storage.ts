import type { ApiShow } from "./api";

// Cópia local só pro Modo Palco, caso a internet caia no meio do show.

const SHOWS_PREFIX = "stagemanager-stage-shows-";
const POSITION_PREFIX = "stagemanager-stage-position-";

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`Erro ao salvar "${key}" no storage:`, error);
  }
}

// chave por banda, pra não misturar contas no mesmo navegador
export function getCachedShows(bandId: number): ApiShow[] | null {
  const saved = read(`${SHOWS_PREFIX}${bandId}`);
  return Array.isArray(saved) ? (saved as ApiShow[]) : null;
}

export function cacheShows(bandId: number, shows: ApiShow[]) {
  write(`${SHOWS_PREFIX}${bandId}`, shows);
}

export function clearStageCache() {
  try {
    Object.keys(localStorage)
      .filter(
        (key) =>
          key.startsWith(SHOWS_PREFIX) || key.startsWith(POSITION_PREFIX)
      )
      .forEach((key) => localStorage.removeItem(key));
  } catch (error) {
    console.error("Erro ao limpar o storage:", error);
  }
}

export function getStagePosition(showId: number): number {
  const saved = read(`${POSITION_PREFIX}${showId}`);
  // valor negativo (cache corrompido) cairia fora da lista de músicas
  return typeof saved === "number" && Number.isInteger(saved) && saved >= 0
    ? saved
    : 0;
}

export function saveStagePosition(showId: number, position: number) {
  write(`${POSITION_PREFIX}${showId}`, position);
}
